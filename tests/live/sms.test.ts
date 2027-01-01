import { describe, expect, it } from 'vitest'
import { as, call, live, must, newPhone, service } from './client'

type Reply = { text: string; status: string; messageId: string }

/** The first weekday that is at least so many days away, at a time in Kenya. */
function visitTime(days: number, time = '09:00') {
  return new Date(`${new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)}T${time}:00+03:00`).toISOString()
}

async function registerMother(language: 'en' | 'sw' = 'en') {
  const phone = newPhone()
  const id = must(await as('workerA').rpc('register_mother', {
    p_full_name: 'Live Demo Mother', p_phone: phone, p_preferred_language: language, p_facility_id: live.facilityA,
    p_consent_given: true, p_due_date_basis: 'lmp', p_lmp_date: visitTime(-100).slice(0, 10),
  }))
  return { id, phone }
}

async function bookVisit(motherId: string, days: number, time?: string) {
  const visit = must(await as('workerA').from('appointments')
    .insert({ mother_id: motherId, facility_id: live.facilityA, scheduled_at: visitTime(days, time) }).select('id, reminders:scheduled_messages(id, status)').single())
  // The reminder is written by a trigger after the visit, so it is read separately.
  const reminder = must(await as('workerA').from('scheduled_messages').select('id, status').eq('appointment_id', visit.id).single())
  return { id: visit.id, reminder }
}

async function text(phone: string, message: string) {
  const { status, data } = await call('sms-simulator', { phone, text: message }, { user: 'workerA' })
  expect(status, JSON.stringify(data)).toBe(200)
  const replies = data.replies as Reply[]
  return { command: data.command as string, text: replies.map((reply) => reply.text).join('\n'), replies }
}

describe('the demonstration, from registration to messages', () => {
  it('runs from start to finish on the hosted system', async () => {
    const mother = await registerMother()
    const visit = await bookVisit(mother.id, 6)
    expect(visit.reminder.status).toBe('pending')

    // Demonstration 3: the commands
    expect((await text(mother.phone, 'MENU')).text).toContain('Welcome to AfyaTech Maternal Health Support')
    const next = await text(mother.phone, '1')
    expect(next.text).toMatch(/^Your next visit is on \w+day \d+ \w+ \d{4} at 9:00 AM at Test Clinic A/)
    expect((await text(mother.phone, '2')).text).toContain('Reply 2 for more')
    expect((await text(mother.phone, '3')).replies).toHaveLength(2)
    expect((await text(mother.phone, '4')).text).toContain('Test Clinic A')
    expect((await text(mother.phone, 'orodha')).text).toContain('Karibu AfyaTech')
    expect((await text(mother.phone, 'what is this')).command).toBe('UNKNOWN')

    // Demonstration 4: STOP blocks everything that is not a consent command
    await text(mother.phone, 'STOP')
    const consent = async () => must(await as('workerA').from('mothers').select('consent_status').eq('id', mother.id).single()).consent_status
    expect(await consent()).toBe('opted_out')

    const template = must(await service.from('message_templates').select('id').eq('is_published', true).eq('category', 'antenatal_care').eq('language', 'en').limit(1).single())
    const [staffMessage, reminder] = await Promise.all([
      call('send-message', { motherId: mother.id, templateId: template.id }, { user: 'workerA' }),
      call('process-reminders', { reminderId: visit.reminder.id }, { user: 'workerA' }),
    ])
    expect([staffMessage.status, staffMessage.error]).toEqual([409, 'CONSENT_BLOCKED'])
    expect(reminder.data).toMatchObject({ claimed: 1, skipped: 1, sent: 0, simulated: 0 })
    const inPerson = await as('workerA').from('consent_events').insert({ mother_id: mother.id, event_type: 'opt_in', channel: 'dashboard', recorded_by: live.users.workerA.id })
    expect(inPerson.error?.hint).toBe('CONSENT_OPTED_OUT')

    await text(mother.phone, 'START')
    expect(await consent()).toBe('opted_out')
    await text(mother.phone, 'YES')
    expect(await consent()).toBe('opted_in')

    // Messages flow again
    const second = await bookVisit(mother.id, 7)
    const [again, sent] = await Promise.all([
      call('process-reminders', { reminderId: second.reminder.id }, { user: 'workerA' }),
      call('send-message', { motherId: mother.id, templateId: template.id }, { user: 'workerA' }),
    ])
    expect(again.data).toMatchObject({ claimed: 1, simulated: 1, provider: 'simulator' })
    expect(sent.data).toMatchObject({ status: 'simulated' })
    expect((await call('process-reminders', { reminderId: second.reminder.id }, { user: 'workerA' })).error).toBe('ALREADY_HANDLED')

    // Demonstration 5: everything is in the SMS Centre, and nothing claims to be delivered
    const log = must(await as('workerA').from('message_logs').select('direction, kind, status, delivered_at, body, reply_to_id').eq('mother_id', mother.id))
    const count = (test: (row: (typeof log)[number]) => boolean) => log.filter(test).length
    expect(count((row) => row.direction === 'inbound')).toBe(10)
    expect(count((row) => row.kind === 'reply' && row.reply_to_id !== null)).toBe(11)
    expect(count((row) => row.status === 'blocked')).toBe(2)
    expect(count((row) => row.kind === 'reminder' && row.status === 'simulated')).toBe(1)
    expect(count((row) => row.status === 'delivered' || row.delivered_at !== null)).toBe(0)

    const events = must(await as('workerA').from('consent_events').select('event_type').eq('mother_id', mother.id).order('created_at'))
    expect(events.map((event) => event.event_type)).toEqual(['opt_in', 'opt_out', 'reactivation_requested', 'reactivation_confirmed'])
  })

  it('answers and reminds a mother in Kiswahili if she prefers it', async () => {
    const mother = await registerMother('sw')
    const visit = await bookVisit(mother.id, 5, '14:30')
    expect((await text(mother.phone, '1')).text).toMatch(/^Miadi yako ijayo ni \S+ \d+ \S+ \d{4}, saa 8:30 mchana \(2:30 PM\), Test Clinic A/)

    await call('process-reminders', { reminderId: visit.reminder.id }, { user: 'workerA' })
    const reminder = must(await as('workerA').from('message_logs').select('body, segments, status').eq('mother_id', mother.id).eq('kind', 'reminder').single())
    expect(reminder.body).toMatch(/^Kikumbusho cha AfyaTech: una miadi \S+ \d+ \S+ \d{4}, saa 8:30 mchana \(2:30 PM\), Test Clinic A/)
    // One part, because every part of an SMS costs money.
    expect(reminder).toMatchObject({ segments: 1, status: 'simulated' })
  })

  it('tells an unregistered number nothing', async () => {
    const phone = newPhone()
    const reply = await text(phone, '1')
    expect(reply.text).toContain('This number is not registered')
    expect(reply.text).not.toContain('Test Clinic')
    expect(must(await as('workerA').from('message_logs').select('id').eq('phone', phone))).toHaveLength(2)
    expect(must(await as('workerB').from('message_logs').select('id').eq('phone', phone))).toHaveLength(0)
  })

  it('refuses wrong input with a clear message', async () => {
    const [phone, empty, garbage] = await Promise.all([
      call('sms-simulator', { phone: '12345', text: 'MENU' }, { user: 'workerA' }),
      call('sms-simulator', { phone: live.motherA.phone, text: '  ' }, { user: 'workerA' }),
      call('sms-simulator', 'nonsense', { user: 'workerA' }),
    ])
    expect([phone.error, empty.error, garbage.error]).toEqual(['INVALID_PHONE', 'INVALID_INPUT', 'INVALID_INPUT'])
  })
})

describe('nothing is processed twice', () => {
  it('the same incoming message, arriving five times at once, counts once', async () => {
    const key = `${live.tag}-duplicate`
    const results = await Promise.all(Array.from({ length: 5 }, () => service.rpc('register_inbound_sms', {
      p_provider: 'africastalking', p_dedupe_key: key, p_provider_message_id: key, p_phone: live.motherA.phone, p_body: 'MENU', p_command: 'MENU',
    }).single()))
    expect(results.filter((result) => must(result).is_new)).toHaveLength(1)
    expect(must(await service.from('message_logs').select('id').eq('provider_message_id', key))).toHaveLength(1)
  })

  it('due reminders go out once, although two schedulers run at the same moment', async () => {
    const mother = await registerMother()
    const visits = await Promise.all([3, 4, 5, 6, 8].map((days) => bookVisit(mother.id, days, '10:00')))
    must(await service.from('scheduled_messages').update({ scheduled_for: new Date(Date.now() - 60_000).toISOString() })
      .in('id', visits.map((visit) => visit.reminder.id)).select('id'))
    const runs = await Promise.all([1, 2].map(() => call('process-reminders', {}, { user: 'admin' })))
    runs.forEach((run) => expect(run.status, JSON.stringify(run.data)).toBe(200))
    const messages = must(await service.from('message_logs').select('appointment_id').eq('mother_id', mother.id).eq('kind', 'reminder'))
    expect(messages.map((message) => message.appointment_id).sort()).toEqual(visits.map((visit) => visit.id).sort())
  })
})

describe("Africa's Talking callbacks", () => {
  const token = process.env.AT_WEBHOOK_TOKEN!
  const report = (id: string, status: string, key = token, more = {}) =>
    call('at-delivery', new URLSearchParams({ id, status, phoneNumber: live.motherA.phone, networkCode: '63902', ...more }), { query: `?token=${key}` })
  const sentMessage = async (providerId: string) => must(await service.from('message_logs').insert({
    direction: 'outbound', kind: 'reminder', provider: 'africastalking', status: 'submitted', mother_id: live.motherA.id,
    phone: live.motherA.phone, body: 'Test', provider_message_id: providerId,
  }).select('id').single())

  it('need the secret token', async () => {
    const [report1, incoming] = await Promise.all([
      report('any', 'Success', 'wrong'),
      call('at-incoming', new URLSearchParams({ from: live.motherA.phone, text: 'STOP', id: 'forged' }), { query: '?token=wrong' }),
    ])
    expect([report1.status, incoming.status]).toEqual([401, 401])
    expect(must(await service.from('mothers').select('consent_status').eq('id', live.motherA.id).single()).consent_status).toBe('opted_in')
  })

  it('move a message to delivered only on the final report', async () => {
    const providerId = `${live.tag}-report`
    const message = await sentMessage(providerId)
    const status = async () => must(await service.from('message_logs').select('status').eq('id', message.id).single()).status
    expect((await report(providerId, 'Sent')).data).toMatchObject({ received: true, matched: true, duplicate: false })
    expect(await status()).toBe('sent')
    expect((await report(providerId, 'Success')).data).toMatchObject({ matched: true, duplicate: false })
    expect(await status()).toBe('delivered')
    expect((await report(providerId, 'Success')).data).toMatchObject({ duplicate: true })
    expect((await report(providerId, 'Buffered')).status).toBe(200)
    expect(await status()).toBe('delivered')
  })

  it('give the reason for a failure in plain words', async () => {
    const providerId = `${live.tag}-failure`
    const message = await sentMessage(providerId)
    // The report that the real sandbox sends, a minute after each message.
    expect((await report(providerId, 'Failed', token, { failureReason: 'DeliveryFailure', retryCount: '0' })).data).toMatchObject({ matched: true })
    expect(must(await service.from('message_logs').select('status, provider_status, error_message, delivered_at').eq('id', message.id).single()))
      .toEqual({ status: 'failed', provider_status: 'Failed', error_message: expect.stringMatching(/^Not delivered, according to Africa's Talking\./), delivered_at: null })
  })
})

describe('the scheduler endpoint', () => {
  it('opens only with its own secret', async () => {
    const [wrong, right] = await Promise.all([
      call('process-reminders', { trigger: 'cron' }, { headers: { 'x-cron-secret': 'wrong' } }),
      call('process-reminders', { trigger: 'cron' }, { headers: { 'x-cron-secret': process.env.CRON_SECRET! } }),
    ])
    expect([wrong.status, right.status]).toEqual([401, 200])
  })
})
