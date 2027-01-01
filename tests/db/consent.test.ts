import type { PGlite, Transaction } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { actAs, createTestDatabase, expectError, ids, inRollback, one, seedBasics } from './harness'

let db: PGlite
beforeAll(async () => {
  db = await createTestDatabase()
  await seedBasics(db)
})
afterAll(() => db.close())

const state = async (tx: Transaction, id: string = ids.motherA) =>
  (await one<{ consent_status: string }>(tx, 'select consent_status from public.mothers where id = $1', [id])).consent_status

const byStaff = (tx: Transaction, type: string) => actAs(tx, ids.workerA, () => tx.query(
  `insert into public.consent_events (mother_id, event_type, channel, recorded_by) values ($1, $2, 'dashboard', $3)`,
  [ids.motherA, type, ids.workerA]))
const bySms = (tx: Transaction, type: string) => tx.query(
  `insert into public.consent_events (mother_id, event_type, channel) values ($1, $2, 'sms')`, [ids.motherA, type])

const register = (tx: Transaction, extra: { phone?: string; consent?: boolean | null; basis?: string; lmp?: string } = {}) =>
  actAs(tx, ids.workerA, () => one<{ id: string }>(tx,
    `select public.register_mother('  Test Mother ', $1, 'sw', $2, $3, 'Verbal consent', $4, $5) as id`,
    [extra.phone ?? '+254700000077', ids.facilityA, extra.consent === undefined ? true : extra.consent, extra.basis ?? null, extra.lmp ?? null]))

describe('registration', () => {
  it('saves the mother, her consent and her pregnancy together', async () => {
    await inRollback(db, async (tx) => {
      const { id } = await register(tx, { basis: 'lmp', lmp: '2026-10-01' })
      expect(await one(tx, 'select full_name, phone, preferred_language, consent_status, registered_by from public.mothers where id = $1', [id]))
        .toEqual({ full_name: 'Test Mother', phone: '+254700000077', preferred_language: 'sw', consent_status: 'opted_in', registered_by: ids.workerA })
      expect(await one(tx, 'select event_type, channel, recorded_by, note from public.consent_events where mother_id = $1', [id]))
        .toEqual({ event_type: 'opt_in', channel: 'dashboard', recorded_by: ids.workerA, note: 'Verbal consent' })
      expect(await one(tx, 'select due_date::text from public.pregnancies where mother_id = $1', [id])).toEqual({ due_date: '2027-07-08' })
    })
  })

  it('records a refusal, and leaves consent open when nothing was asked', async () => {
    await inRollback(db, async (tx) => {
      expect(await state(tx, (await register(tx, { consent: false })).id)).toBe('declined')
      expect(await state(tx, (await register(tx, { consent: null, phone: '+254700000078' })).id)).toBe('not_recorded')
    })
  })

  it('saves nothing when one part fails', async () => {
    await inRollback(db, async (tx) => {
      await expectError(tx, () => register(tx, { basis: 'lmp' }))
      expect((await tx.query(`select 1 from public.mothers where phone = '+254700000077'`)).rows).toEqual([])
    })
  })

  it('refuses a phone number that is already active, but frees it when the record is closed', async () => {
    await inRollback(db, async (tx) => {
      expect((await expectError(tx, () => register(tx, { phone: '+254700000001' }))).code).toBe('23505')
      await actAs(tx, ids.workerA, () => tx.query(`update public.mothers set status = 'inactive' where id = $1`, [ids.motherA]))
      await register(tx, { phone: '+254700000001' })
    })
  })

  it.each(['0712345678', '+254812345678', '+25471234567', '254712345678', '+255712345678'])('refuses the number %s', async (phone) => {
    await inRollback(db, async (tx) => {
      expect((await expectError(tx, () => register(tx, { phone }))).code).toBe('23514')
    })
  })
})

describe('consent', () => {
  it('starts without consent even if the insert claims otherwise', async () => {
    await inRollback(db, async (tx) => {
      const row = await one<{ consent_status: string }>(tx,
        `insert into public.mothers (facility_id, full_name, phone, consent_status) values ($1, 'X Y', '+254700000079', 'opted_in') returning consent_status`,
        [ids.facilityA])
      expect(row.consent_status).toBe('not_recorded')
    })
  })

  it('cannot be set directly, not even with the server key', async () => {
    await inRollback(db, async (tx) => {
      const staff = await expectError(tx, () => actAs(tx, ids.admin, () => tx.query(`update public.mothers set consent_status = 'opted_in'`)))
      expect(staff.code).toBe('42501')
      const server = await expectError(tx, () => tx.query(`update public.mothers set consent_status = 'opted_in'`))
      expect(server.hint).toBe('CONSENT_EVENT_REQUIRED')
    })
  })

  it('lets staff record a yes, a no and a withdrawal made in person', async () => {
    await inRollback(db, async (tx) => {
      await byStaff(tx, 'decline')
      expect(await state(tx)).toBe('declined')
      await byStaff(tx, 'opt_in')
      expect(await state(tx)).toBe('opted_in')
      await byStaff(tx, 'opt_out')
      expect(await state(tx)).toBe('opted_out')
    })
  })

  it('never lets staff undo an opt-out, also not by a detour', async () => {
    await inRollback(db, async (tx) => {
      await bySms(tx, 'opt_in')
      await bySms(tx, 'opt_out')
      for (const type of ['opt_in', 'decline', 'opt_out']) {
        expect((await expectError(tx, () => byStaff(tx, type))).hint, type).toBe('CONSENT_OPTED_OUT')
      }
      for (const type of ['reactivation_requested', 'reactivation_confirmed']) {
        expect((await expectError(tx, () => byStaff(tx, type))).code, type).toMatch(/42501|P0001/)
      }
      expect(await state(tx)).toBe('opted_out')
    })
  })

  it('does not let staff pretend that an event came by SMS or from a colleague', async () => {
    await inRollback(db, async (tx) => {
      for (const [channel, by] of [['sms', ids.workerA], ['dashboard', ids.admin]]) {
        const error = await expectError(tx, () => actAs(tx, ids.workerA, () => tx.query(
          `insert into public.consent_events (mother_id, event_type, channel, recorded_by) values ($1, 'opt_in', $2, $3)`,
          [ids.motherA, channel, by])))
        expect(error.code).toBe('42501')
      }
    })
  })

  it('needs a confirmation after START before messages resume', async () => {
    await inRollback(db, async (tx) => {
      await bySms(tx, 'opt_out')
      await bySms(tx, 'reactivation_requested')
      expect(await state(tx)).toBe('opted_out')
      await bySms(tx, 'reactivation_confirmed')
      expect(await state(tx)).toBe('opted_in')
    })
  })

  it('keeps the full history unchangeable', async () => {
    await inRollback(db, async (tx) => {
      await bySms(tx, 'opt_in')
      const error = await expectError(tx, () => tx.query(`update public.consent_events set event_type = 'opt_out'`))
      expect(error.hint).toBe('CONSENT_APPEND_ONLY')
    })
  })
})
