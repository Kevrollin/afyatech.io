import { describe, expect, it } from 'vitest'
import type { ConsentStatus, Template } from '@shared/domain.ts'
import type { MessageLog, OutboundMessage } from '@shared/outbound.ts'
import { simulatorProvider } from '@shared/providers/simulator.ts'
import type { SendResult, SmsProvider } from '@shared/providers/types.ts'
import { type DueReminder, nextAttempt, type Outcome, processReminders, type ReminderStore, skipReason } from '@shared/reminders.ts'
import { facility, NOW, settings } from './memory-store'

const VISIT = new Date('2027-01-02T09:00:00+03:00')
const reminder = (changes: Partial<DueReminder> = {}): DueReminder => ({
  id: 'r1', attempts: 1, appointmentId: 'a1', visitAt: VISIT, visitStatus: 'scheduled', visitUnchanged: true,
  motherId: 'm1', motherStatus: 'active', phone: '+254700000101', language: 'en', facility, ...changes,
})

class MemoryLog implements MessageLog {
  messages: (OutboundMessage & { status: string; reason?: string })[] = []
  async create(message: OutboundMessage & { status: 'queued' | 'blocked'; reason?: string }) {
    this.messages.push({ ...message })
    return String(this.messages.length)
  }
  async recordResult(id: string, result: SendResult) {
    this.messages[Number(id) - 1]!.status = result.status
    return result.status
  }
}

function setup(due: DueReminder[], options: { consent?: ConsentStatus; templates?: Template[]; result?: SendResult | (() => Promise<SendResult>) } = {}) {
  const log = new MemoryLog()
  const finished: Record<string, Outcome> = {}
  const store: ReminderStore = {
    claim: async (_limit, id) => due.splice(0).filter((item) => !id || item.id === id),
    currentConsent: async () => options.consent ?? 'opted_in',
    templates: async () => options.templates ?? [],
    finish: async (id, outcome) => { finished[id] = outcome },
  }
  let sends = 0
  const provider: SmsProvider = options.result
    ? { name: 'africastalking', live: false, send: async () => { sends++; return typeof options.result === 'function' ? options.result() : options.result! } }
    : simulatorProvider
  const run = () => processReminders({ store, provider, log, settings, clock: () => NOW })
  return { run, log, finished, sends: () => sends }
}

describe('a due reminder', () => {
  it('is simulated, and says so', async () => {
    const { run, log, finished } = setup([reminder()])
    expect(await run()).toEqual({ claimed: 1, sent: 0, simulated: 1, skipped: 0, failed: 0, retried: 0 })
    expect(finished.r1).toMatchObject({ status: 'simulated', messageId: '1' })
    expect(log.messages[0]).toMatchObject({
      kind: 'reminder', status: 'simulated', appointmentId: 'a1',
      text: 'AfyaTech reminder: you have a clinic visit on Saturday 2 January 2027 at 9:00 AM at Kisima Demo Health Centre. Reply 1 for details or STOP to unsubscribe.',
    })
  })

  it('uses the approved template in the language of the mother', async () => {
    const { run, log } = setup([reminder({ language: 'sw' })], { templates: [{ id: 't', key: 'visit', body: 'Miadi: {appointment_date}, {appointment_time}, {facility_name}.' }] })
    await run()
    expect(log.messages[0]).toMatchObject({ language: 'sw', templateId: 't', text: 'Miadi: Jumamosi 2 Januari 2027, saa 3:00 asubuhi (9:00 AM), Kisima Demo Health Centre.' })
  })

  it('is recorded as sent, not as delivered, when the provider accepts it', async () => {
    const { run, finished } = setup([reminder()], { result: { status: 'submitted', providerMessageId: 'AT1', retryable: false } })
    expect((await run()).sent).toBe(1)
    expect(finished.r1).toMatchObject({ status: 'sent', reason: 'Accepted by the SMS provider.' })
  })

  it('goes out once, even when the scheduler runs again', async () => {
    const { run, sends } = setup([reminder()], { result: { status: 'submitted', retryable: false } })
    await run()
    expect((await run()).claimed).toBe(0)
    expect(sends()).toBe(1)
  })
})

describe('consent', () => {
  it.each(['opted_out', 'declined', 'not_recorded'] as const)('blocks the reminder when it is %s', async (consent) => {
    const { run, log, finished, sends } = setup([reminder()], { consent, result: { status: 'submitted', retryable: false } })
    expect((await run()).skipped).toBe(1)
    expect(sends()).toBe(0)
    expect(finished.r1!.status).toBe('skipped')
    expect(log.messages).toHaveLength(1)
    expect(log.messages[0]).toMatchObject({ status: 'blocked', reason: finished.r1!.reason })
  })
})

describe('a visit that changed', () => {
  it.each([
    [{ visitStatus: 'cancelled' }, 'no longer scheduled'], [{ visitUnchanged: false }, 'moved'],
    [{ visitAt: new Date('2027-01-01T08:00:00+03:00') }, 'has passed'], [{ motherStatus: 'inactive' }, 'inactive'],
  ] as const)('gets no reminder: %j', async (changes, words) => {
    expect(skipReason(reminder(changes), 'opted_in', NOW)).toContain(words)
    const { run, log, sends } = setup([reminder(changes)], { result: { status: 'submitted', retryable: false } })
    expect((await run()).skipped).toBe(1)
    expect([sends(), log.messages.length]).toEqual([0, 0])
  })
})

describe('failures', () => {
  const failure = (retryable: boolean): SendResult => ({ status: 'failed', error: 'Gateway error', retryable })

  it('are tried again later when they are temporary', async () => {
    const { run, finished } = setup([reminder()], { result: failure(true) })
    expect(await run()).toMatchObject({ failed: 0, retried: 1 })
    expect(finished.r1).toMatchObject({ status: 'failed', reason: 'Gateway error', retryAt: new Date('2027-01-01T09:05:00+03:00') })
  })

  it('are final when they are permanent or the limit is reached', async () => {
    for (const [attempts, retryable] of [[1, false], [3, true]] as const) {
      const { run, finished } = setup([reminder({ attempts })], { result: failure(retryable) })
      expect((await run()).failed).toBe(1)
      expect(finished.r1!.retryAt).toBeUndefined()
    }
  })

  it('wait longer each time, but never until shortly before the visit', () => {
    const minutes = (attempts: number, visitAt = VISIT) => {
      const at = nextAttempt(attempts, 5, visitAt, NOW)
      return at && (at.getTime() - NOW.getTime()) / 60_000
    }
    expect([1, 2, 3, 4, 5].map((n) => minutes(n))).toEqual([5, 15, 45, 90, null])
    expect(minutes(1, new Date(NOW.getTime() + 64 * 60_000))).toBeNull()
  })

  it('of unknown outcome are not repeated', async () => {
    const { run, finished } = setup([reminder()], { result: { status: 'unknown', error: 'No answer in time.', retryable: false } })
    expect((await run()).failed).toBe(1)
    expect(finished.r1).toMatchObject({ status: 'failed', reason: 'No answer in time.' })
  })

  it('of one reminder do not stop the others', async () => {
    let call = 0
    const { run } = setup([reminder(), reminder({ id: 'r2' }), reminder({ id: 'r3' })], {
      result: async () => { if (++call === 1) throw new Error('bug'); return { status: 'submitted', retryable: false } },
    })
    expect(await run()).toMatchObject({ claimed: 3, sent: 2, failed: 1 })
  })
})
