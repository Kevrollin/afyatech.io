import type { PGlite, Transaction } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { actAs, createTestDatabase, expectError, ids, inRollback, one, seedBasics } from './harness'

let db: PGlite
beforeAll(async () => {
  db = await createTestDatabase()
  await seedBasics(db)
})
afterAll(() => db.close())

describe('incoming messages', () => {
  type Inbound = { is_new: boolean; event_id: string; message_id: string; mother_id: string | null; recent_count: number }
  const receive = (tx: Transaction, key: string, phone = '+254700000001') => one<Inbound>(tx,
    `select * from public.register_inbound_sms('africastalking', $1, $1, $2, 'MENU', 'MENU')`, [key, phone])

  it('links the message to the registered mother', async () => {
    await inRollback(db, async (tx) => {
      expect(await receive(tx, 'at-1')).toMatchObject({ is_new: true, mother_id: ids.motherA, recent_count: 1 })
      expect(await receive(tx, 'at-2', '+254700000099')).toMatchObject({ is_new: true, mother_id: null, recent_count: 1 })
    })
  })

  it('does not match an inactive record', async () => {
    await inRollback(db, async (tx) => {
      await tx.query(`update public.mothers set status = 'inactive' where id = $1`, [ids.motherA])
      expect((await receive(tx, 'at-1')).mother_id).toBeNull()
    })
  })

  it('stores a repeated delivery once', async () => {
    await inRollback(db, async (tx) => {
      const first = await receive(tx, 'at-1')
      for (let i = 0; i < 2; i++) {
        expect(await receive(tx, 'at-1')).toMatchObject({ is_new: false, message_id: first.message_id })
      }
      expect(await one(tx, 'select count(*)::int as n from public.message_logs')).toEqual({ n: 1 })
      expect(await one(tx, 'select duplicate_count as n from public.webhook_events')).toEqual({ n: 2 })
    })
  })

  it('allows another attempt when the first one failed', async () => {
    await inRollback(db, async (tx) => {
      const first = await receive(tx, 'at-1')
      await tx.query(`update public.webhook_events set status = 'failed' where id = $1`, [first.event_id])
      expect(await receive(tx, 'at-1')).toMatchObject({ is_new: true, message_id: first.message_id })
      expect((await receive(tx, 'at-1')).is_new).toBe(false)
      expect(await one(tx, 'select count(*)::int as n from public.message_logs')).toEqual({ n: 1 })
    })
  })
})

describe('delivery status', () => {
  const send = async (tx: Transaction) => (await one<{ id: string }>(tx, `
    insert into public.message_logs (direction, kind, provider, status, mother_id, phone, body)
    values ('outbound', 'reminder', 'africastalking', 'queued', $1, '+254700000001', 'Hello') returning id`, [ids.motherA])).id
  const accept = (tx: Transaction, id: string) => one<{ s: string }>(tx,
    `select public.record_send_result($1, 'submitted', 'ATX-1', 'Success') as s`, [id])
  const report = (tx: Transaction, status: string, raw: string, reason: string | null = null) => one(tx,
    `select * from public.apply_delivery_report('africastalking', 'ATX-1', $1::public.message_status, $2, $3)`, [status, raw, reason])
  const current = async (tx: Transaction) => one<{ status: string; delivered: boolean }>(tx,
    'select status, delivered_at is not null as delivered from public.message_logs')

  it('does not call an accepted message delivered', async () => {
    await inRollback(db, async (tx) => {
      await accept(tx, await send(tx))
      expect(await current(tx)).toEqual({ status: 'submitted', delivered: false })
      await report(tx, 'sent', 'Sent')
      expect(await current(tx)).toEqual({ status: 'sent', delivered: false })
      await report(tx, 'delivered', 'Success')
      expect(await current(tx)).toEqual({ status: 'delivered', delivered: true })
    })
  })

  it('ignores reports that arrive late or twice', async () => {
    await inRollback(db, async (tx) => {
      await accept(tx, await send(tx))
      expect(await report(tx, 'delivered', 'Success')).toEqual({ is_new: true, matched: true })
      expect(await report(tx, 'sent', 'Sent')).toEqual({ is_new: true, matched: true })
      expect(await report(tx, 'delivered', 'Success')).toEqual({ is_new: false, matched: true })
      expect((await current(tx)).status).toBe('delivered')
    })
  })

  it('keeps the reason of a failure', async () => {
    await inRollback(db, async (tx) => {
      await accept(tx, await send(tx))
      await report(tx, 'failed', 'Failed', 'UserInBlackList')
      expect(await one(tx, 'select status, provider_status, error_message from public.message_logs'))
        .toEqual({ status: 'failed', provider_status: 'Failed', error_message: 'UserInBlackList' })
    })
  })

  it('applies a report that overtakes the answer to the send request', async () => {
    await inRollback(db, async (tx) => {
      const id = await send(tx)
      expect(await report(tx, 'delivered', 'Success')).toEqual({ is_new: true, matched: false })
      expect((await accept(tx, id)).s).toBe('delivered')
      expect(await one(tx, 'select status, message_id from public.webhook_events')).toEqual({ status: 'processed', message_id: id })
    })
  })
})

describe('health content', () => {
  const draft = (tx: Transaction, user: string, status = 'draft') => actAs(tx, user, () => one<{ id: string }>(tx, `
    insert into public.message_templates (key, category, language, title, body, review_status)
    values ('rest_well', 'maternal_wellbeing', 'en', 'Rest', 'A fictional test message about rest.', $1) returning id`, [status]))
  const change = (tx: Transaction, user: string, id: string, set: string) =>
    actAs(tx, user, () => tx.query(`update public.message_templates set ${set} where id = '${id}'`))
  const state = (tx: Transaction, id: string) => one(tx,
    'select review_status, is_published, reviewed_by from public.message_templates where id = $1', [id])

  it('goes from draft to review to approval to publication', async () => {
    await inRollback(db, async (tx) => {
      const { id } = await draft(tx, ids.workerA)
      await change(tx, ids.workerA, id, `review_status = 'pending_review'`)
      await change(tx, ids.reviewer, id, `review_status = 'approved'`)
      await change(tx, ids.reviewer, id, 'is_published = true')
      expect(await state(tx, id)).toEqual({ review_status: 'approved', is_published: true, reviewed_by: ids.reviewer })
    })
  })

  it('cannot start out approved', async () => {
    await inRollback(db, async (tx) => {
      const { id } = await draft(tx, ids.workerA, 'approved')
      expect(await state(tx, id)).toEqual({ review_status: 'draft', is_published: false, reviewed_by: null })
    })
  })

  it('leaves clinical approval to the reviewer', async () => {
    await inRollback(db, async (tx) => {
      const { id } = await draft(tx, ids.workerA, 'pending_review')
      for (const user of [ids.workerA, ids.admin]) {
        expect((await expectError(tx, () => change(tx, user, id, `review_status = 'approved'`))).hint).toBe('CONTENT_REVIEWER_ONLY')
      }
      expect((await expectError(tx, () => change(tx, ids.reviewer, id, 'is_published = true'))).hint).toBe('CONTENT_NOT_APPROVED')
    })
  })

  it('allows demonstration approval only by an administrator while demonstration mode is on', async () => {
    await inRollback(db, async (tx) => {
      const { id } = await draft(tx, ids.workerA, 'pending_review')
      const demo = `review_status = 'demo_approved'`
      expect((await expectError(tx, () => change(tx, ids.reviewer, id, demo))).hint).toBe('CONTENT_ADMIN_ONLY')
      await tx.exec('update public.system_settings set demo_mode = false')
      expect((await expectError(tx, () => change(tx, ids.admin, id, demo))).hint).toBe('CONTENT_DEMO_OFF')
      await tx.exec('update public.system_settings set demo_mode = true')
      await change(tx, ids.admin, id, demo)
      expect(await state(tx, id)).toMatchObject({ review_status: 'demo_approved' })
    })
  })

  it('withdraws approval when the text changes', async () => {
    await inRollback(db, async (tx) => {
      const { id } = await draft(tx, ids.workerA, 'pending_review')
      await change(tx, ids.reviewer, id, `review_status = 'approved'`)
      await change(tx, ids.reviewer, id, 'is_published = true')
      await change(tx, ids.admin, id, `body = 'A different fictional message, not reviewed.'`)
      expect(await state(tx, id)).toEqual({ review_status: 'draft', is_published: false, reviewed_by: null })
    })
  })

  it('stops health workers from changing or withdrawing published content', async () => {
    await inRollback(db, async (tx) => {
      const { id } = await draft(tx, ids.workerA, 'pending_review')
      await change(tx, ids.reviewer, id, `review_status = 'approved'`)
      await change(tx, ids.reviewer, id, 'is_published = true')
      for (const set of ['is_published = false', `body = 'Changed without permission.'`]) {
        expect((await expectError(tx, () => change(tx, ids.workerA, id, set))).hint).toBe('CONTENT_PUBLISHED_LOCKED')
      }
    })
  })
})

describe('the figures of the overview', () => {
  it('count every message where it belongs', async () => {
    await inRollback(db, async (tx) => {
      await tx.query(`insert into public.message_logs (direction, kind, provider, status, phone, body, mother_id)
        select 'outbound', 'reply', 'africastalking', s::public.message_status, '+254700000001', 'Text', $1
        from unnest(array['queued', 'submitted', 'sent', 'delivered', 'simulated', 'failed', 'unknown', 'blocked']) s`, [ids.motherA])
      const { s } = await actAs(tx, ids.admin, () => one<{ s: { messages: object } }>(tx, 'select public.dashboard_summary() as s'))
      expect(s.messages).toEqual({ received: 0, sent: 4, pending: 1, failed: 1 })
    })
  })
})

describe('reports', () => {
  it('counts by day and refuses an endless period', async () => {
    await inRollback(db, async (tx) => {
      type Report = { mothers_registered: number; registrations_by_day: { count: number }[]; mothers_by_language: object }
      const { r } = await actAs(tx, ids.admin, () => one<{ r: Report }>(tx,
        `select public.report_summary(((now() at time zone 'Africa/Nairobi')::date - 6), (now() at time zone 'Africa/Nairobi')::date) as r`))
      expect(r.mothers_registered).toBe(2)
      expect(r.registrations_by_day.map((d) => d.count)).toEqual([0, 0, 0, 0, 0, 0, 2])
      expect(r.mothers_by_language).toEqual({ en: 2 })
      const error = await expectError(tx, () => actAs(tx, ids.admin, () => tx.query(`select public.report_summary('2020-01-01', '2026-01-01')`)))
      expect(error.hint).toBe('REPORT_PERIOD')
    })
  })

  it('counts a message by day only when it went out', async () => {
    await inRollback(db, async (tx) => {
      await tx.query(`insert into public.message_logs (direction, kind, provider, status, phone, body, mother_id)
        select 'outbound', 'reply', 'simulator', s::public.message_status, '+254700000001', 'Text', $1
        from unnest(array['simulated', 'blocked', 'failed', 'delivered']) s`, [ids.motherA])
      type Report = { messages_by_day: { inbound: number; outbound: number }[]; outbound_by_status: object }
      const { r } = await actAs(tx, ids.admin, () => one<{ r: Report }>(tx,
        `select public.report_summary((now() at time zone 'Africa/Nairobi')::date, (now() at time zone 'Africa/Nairobi')::date) as r`))
      expect(r.messages_by_day).toMatchObject([{ inbound: 0, outbound: 2 }])
      expect(r.outbound_by_status).toEqual({ simulated: 1, blocked: 1, failed: 1, delivered: 1 })
    })
  })
})
