import type { PGlite, Transaction } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { actAs, createTestDatabase, expectError, ids, inRollback, one, seedBasics } from './harness'

let db: PGlite
beforeAll(async () => {
  db = await createTestDatabase()
  await seedBasics(db)
})
afterAll(() => db.close())

/** A local (Nairobi) wall-clock time some days from now. */
const local = (days: number, time: string) =>
  `(((now() at time zone 'Africa/Nairobi')::date + ${days} + time '${time}') at time zone 'Africa/Nairobi')`

const book = (tx: Transaction, days: number, time: string) => one<{ id: string }>(tx,
  `insert into public.appointments (mother_id, facility_id, scheduled_at) values ($1, $2, ${local(days, time)}) returning id`,
  [ids.motherA, ids.facilityA])

/** Reminders as "sequence status days time", with days counted back from the visit. */
const plan = async (tx: Transaction, visitId: string) =>
  (await tx.query<{ line: string }>(`
    select s.sequence || ' ' || s.status || ' '
      || ((s.scheduled_for at time zone 'Africa/Nairobi')::date - (s.appointment_time at time zone 'Africa/Nairobi')::date)
      || ' ' || to_char(s.scheduled_for at time zone 'Africa/Nairobi', 'HH24:MI') as line
    from public.scheduled_messages s where s.appointment_id = $1 order by s.sequence, s.appointment_time`, [visitId])).rows.map((r) => r.line)

const makeDue = (tx: Transaction) =>
  tx.query(`update public.scheduled_messages set scheduled_for = now() - interval '1 minute' where status = 'pending'`)

type Claimed = { reminder_id: string; attempts: number; consent_status: string; phone: string; visit_unchanged: boolean }
const claim = async (tx: Transaction, reminderId: string | null = null) =>
  (await tx.query<Claimed>('select * from public.claim_due_reminders(50, $1)', [reminderId])).rows

describe('planning', () => {
  it.each([
    ['10:00', '1 pending -1 10:00'],
    ['06:30', '1 pending -1 08:00'], // not before the sending window opens
    ['21:00', '1 pending -1 20:00'], // not after it closes
  ])('plans a visit at %s as "%s"', async (time, expected) => {
    await inRollback(db, async (tx) => {
      const { id } = await book(tx, 5, time)
      expect(await plan(tx, id)).toEqual([expected])
    })
  })

  it('uses the evening before when a short lead time would come too late', async () => {
    await inRollback(db, async (tx) => {
      await tx.exec(`update public.system_settings set reminder_lead_hours = 2`)
      expect(await plan(tx, (await book(tx, 5, '08:30')).id)).toEqual(['1 pending -1 20:00'])
      expect(await plan(tx, (await book(tx, 6, '09:00')).id)).toEqual(['1 pending 0 08:00'])
    })
  })

  it('finds the next moment at which sending is allowed', async () => {
    const next = async (moment: string) => (await one<{ t: string }>(db as unknown as Transaction, `
      select to_char(private.next_send_time($1::timestamptz, 'Africa/Nairobi', '08:00', '20:00') at time zone 'Africa/Nairobi', 'DD HH24:MI') as t`,
      [moment])).t
    expect(await next('2027-01-10 05:00+03')).toBe('10 08:00')
    expect(await next('2027-01-10 12:34+03')).toBe('10 12:34')
    expect(await next('2027-01-10 22:00+03')).toBe('11 08:00')
  })

  it('moves the reminder with the visit and never keeps two', async () => {
    await inRollback(db, async (tx) => {
      const { id } = await book(tx, 5, '10:00')
      await tx.query(`update public.appointments set scheduled_at = ${local(6, '11:00')} where id = $1`, [id])
      expect(await plan(tx, id)).toEqual(['1 cancelled -1 10:00', '1 pending -1 11:00'])
      await tx.query(`update public.appointments set scheduled_at = ${local(5, '10:00')} where id = $1`, [id])
      expect(await plan(tx, id)).toEqual(['1 pending -1 10:00', '1 cancelled -1 11:00'])
      expect(await one(tx, 'select reschedule_count as n from public.appointments where id = $1', [id])).toEqual({ n: 2 })
    })
  })

  it('cancels the reminder with the visit', async () => {
    await inRollback(db, async (tx) => {
      const { id } = await book(tx, 5, '10:00')
      await actAs(tx, ids.workerA, () => tx.query(
        `update public.appointments set status = 'cancelled', cancel_reason = 'Moved away' where id = $1`, [id]))
      expect(await one(tx, 'select status, outcome_reason from public.scheduled_messages where appointment_id = $1', [id]))
        .toEqual({ status: 'cancelled', outcome_reason: 'The appointment was cancelled.' })
    })
  })

  it('follows changes to the settings, including a second reminder', async () => {
    await inRollback(db, async (tx) => {
      const { id } = await book(tx, 9, '10:00')
      await actAs(tx, ids.admin, () => tx.query(`update public.system_settings set reminder_lead_hours = 72, second_reminder_lead_hours = 24`))
      expect(await plan(tx, id)).toEqual(['1 pending -3 10:00', '2 pending -1 10:00'])
      await actAs(tx, ids.admin, () => tx.query(`update public.system_settings set second_reminder_lead_hours = null`))
      expect(await plan(tx, id)).toEqual(['1 pending -3 10:00', '2 cancelled -1 10:00'])
    })
  })

  it('never reopens a reminder that was already handled', async () => {
    await inRollback(db, async (tx) => {
      const { id } = await book(tx, 5, '10:00')
      await tx.exec(`update public.scheduled_messages set status = 'sent', processed_at = now()`)
      await tx.exec(`update public.system_settings set reminder_lead_hours = 48`)
      await tx.query(`update public.appointments set notes = 'Bring the clinic card' where id = $1`, [id])
      expect(await plan(tx, id)).toEqual(['1 sent -1 10:00'])
    })
  })
})

describe('booking rules', () => {
  it('refuses a visit in the past, a double booking and another mother’s pregnancy', async () => {
    await inRollback(db, async (tx) => {
      const attempt = (values: string) => expectError(tx, () => actAs(tx, ids.workerA, () => tx.query(
        `insert into public.appointments (mother_id, facility_id, scheduled_at, pregnancy_id) values ('${ids.motherA}', '${ids.facilityA}', ${values})`)))
      expect((await attempt(`now() - interval '1 hour', null`)).hint).toBe('APPOINTMENT_IN_PAST')
      await book(tx, 5, '10:00')
      expect((await attempt(`${local(5, '10:00')}, null`)).code).toBe('23505')
      const other = await one<{ id: string }>(tx,
        `insert into public.pregnancies (mother_id, due_date, due_date_basis) values ($1, current_date + 90, 'ultrasound') returning id`, [ids.motherB])
      expect((await attempt(`${local(7, '10:00')}, '${other.id}'`)).hint).toBe('APPOINTMENT_PREGNANCY')
    })
  })

  it('does not close a visit before its day', async () => {
    await inRollback(db, async (tx) => {
      const { id } = await book(tx, 5, '10:00')
      for (const status of ['completed', 'missed']) {
        const error = await expectError(tx, () => actAs(tx, ids.workerA, () =>
          tx.query(`update public.appointments set status = '${status}' where id = $1`, [id])))
        expect(error.hint).toBe('APPOINTMENT_IN_FUTURE')
      }
    })
  })
})

describe('processing', () => {
  it('hands out a due reminder once, however often the scheduler runs', async () => {
    await inRollback(db, async (tx) => {
      await book(tx, 5, '10:00')
      expect(await claim(tx)).toEqual([])
      await makeDue(tx)
      const first = await claim(tx)
      expect(first).toMatchObject([{ attempts: 1, phone: '+254700000001', consent_status: 'not_recorded', visit_unchanged: true }])
      expect(await claim(tx)).toEqual([])
      await tx.query(`select public.finish_reminder($1, 'simulated')`, [first[0]!.reminder_id])
      expect(await claim(tx)).toEqual([])
      expect(await one(tx, 'select status, attempts from public.scheduled_messages')).toEqual({ status: 'simulated', attempts: 1 })
    })
  })

  it('puts a reminder back for a controlled retry', async () => {
    await inRollback(db, async (tx) => {
      await book(tx, 5, '10:00')
      await makeDue(tx)
      const [item] = await claim(tx)
      await tx.query(`select public.finish_reminder($1, 'failed', 'Provider unavailable', null, now() + interval '5 minutes')`, [item!.reminder_id])
      expect(await claim(tx)).toEqual([])
      await makeDue(tx)
      expect(await claim(tx)).toMatchObject([{ attempts: 2 }])
    })
  })

  it('closes a reminder whose run died, instead of risking a duplicate', async () => {
    await inRollback(db, async (tx) => {
      await book(tx, 5, '10:00')
      await makeDue(tx)
      await claim(tx)
      await tx.exec(`update public.scheduled_messages set locked_at = now() - interval '11 minutes'`)
      expect(await claim(tx)).toEqual([])
      expect(await one(tx, 'select status from public.scheduled_messages')).toEqual({ status: 'failed' })
    })
  })

  it('stops when reminders are turned off, but still allows one by hand', async () => {
    await inRollback(db, async (tx) => {
      await book(tx, 5, '10:00')
      await makeDue(tx)
      await tx.exec('update public.system_settings set reminders_enabled = false')
      expect(await claim(tx)).toEqual([])
      const { id } = await one<{ id: string }>(tx, 'select id from public.scheduled_messages')
      expect(await claim(tx, id)).toHaveLength(1)
    })
  })

  it('records a finished reminder only once', async () => {
    await inRollback(db, async (tx) => {
      await book(tx, 5, '10:00')
      await makeDue(tx)
      const [item] = await claim(tx)
      const finish = async (status: string) =>
        (await one<{ ok: boolean }>(tx, 'select public.finish_reminder($1, $2::public.reminder_status) as ok', [item!.reminder_id, status])).ok
      expect(await finish('sent')).toBe(true)
      expect(await finish('failed')).toBe(false)
      expect(await one(tx, 'select status from public.scheduled_messages')).toEqual({ status: 'sent' })
    })
  })
})

describe('schedule', () => {
  it('calls the protected function only when something is due', async () => {
    await inRollback(db, async (tx) => {
      await book(tx, 5, '10:00')
      await tx.exec('select private.run_due_reminders()')
      expect((await tx.query('select 1 from net.requests')).rows).toHaveLength(0)
      await makeDue(tx)
      expect((await expectError(tx, () => tx.exec('select private.run_due_reminders()'))).message).toMatch(/Vault secrets/)
      await tx.exec(`insert into vault.secrets values ('project_url', 'https://example.supabase.co/'), ('cron_secret', 'abc')`)
      await tx.exec('select private.run_due_reminders()')
      expect(await one(tx, `select url, headers ->> 'x-cron-secret' as secret from net.requests`))
        .toEqual({ url: 'https://example.supabase.co/functions/v1/process-reminders', secret: 'abc' })
    })
  })

  it('erases old message text but keeps the record', async () => {
    await inRollback(db, async (tx) => {
      await tx.exec(`insert into public.message_logs (direction, kind, provider, status, phone, body, created_at) values
        ('inbound', 'command', 'simulator', 'received', '+254700000099', 'old text', now() - interval '91 days'),
        ('inbound', 'command', 'simulator', 'received', '+254700000099', 'new text', now() - interval '89 days')`)
      await tx.exec('select private.run_housekeeping()')
      const { rows } = await tx.query('select body, body_erased_at is not null as erased from public.message_logs order by created_at')
      expect(rows).toEqual([{ body: null, erased: true }, { body: 'new text', erased: false }])
    })
  })

  it('shows the state of the job to administrators only', async () => {
    await inRollback(db, async (tx) => {
      const error = await expectError(tx, () => actAs(tx, ids.workerA, () => tx.query('select public.scheduler_status()')))
      expect(error.code).toBe('42501')
      const { s } = await actAs(tx, ids.admin, () => one<{ s: object }>(tx, 'select public.scheduler_status() as s'))
      expect(s).toMatchObject({ scheduled: true, active: true, schedule: '*/5 * * * *', secrets_ready: false })
    })
  })
})
