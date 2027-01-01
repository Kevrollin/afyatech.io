import type { PGlite, Transaction } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { actAs, createTestDatabase, expectError, ids, inRollback, one, seedBasics } from './harness'

let db: PGlite
beforeAll(async () => {
  db = await createTestDatabase()
  await seedBasics(db)
  await db.exec(`
    insert into public.appointments (mother_id, facility_id, scheduled_at) values
      ('${ids.motherA}', '${ids.facilityA}', now() + interval '5 days'),
      ('${ids.motherB}', '${ids.facilityB}', now() + interval '5 days');
    insert into public.message_logs (direction, kind, provider, status, mother_id, phone, body) values
      ('inbound', 'command', 'simulator', 'received', '${ids.motherA}', '+254700000001', 'MENU'),
      ('inbound', 'command', 'simulator', 'received', '${ids.motherB}', '+254700000002', 'MENU'),
      ('inbound', 'command', 'africastalking', 'received', null, '+254700000099', 'HELLO');
    insert into public.webhook_events (provider, event_type, dedupe_key) values ('africastalking', 'incoming_sms', 'x1');
  `)
})
afterAll(() => db.close())

const count = async (tx: Transaction, table: string) =>
  (await one<{ n: number }>(tx, `select count(*)::int as n from public.${table}`)).n

const tables = [
  'facilities', 'profiles', 'mothers', 'pregnancies', 'appointments', 'consent_events', 'message_templates',
  'message_logs', 'sms_sessions', 'scheduled_messages', 'webhook_events', 'audit_logs', 'system_settings', 'reminder_runs',
]

describe('closed by default', () => {
  it('has Row Level Security on for every table', async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`)
    expect(rows).toEqual([])
    expect((await db.query(`select 1 from pg_tables where schemaname = 'public'`)).rows).toHaveLength(tables.length)
  })

  it.each(tables)('refuses anonymous access to %s', async (table) => {
    await inRollback(db, async (tx) => {
      const error = await expectError(tx, () => actAs(tx, null, () => tx.query(`select * from public.${table}`)))
      expect(error.code).toBe('42501')
    })
  })

  it('shows nothing to an account without a profile', async () => {
    await inRollback(db, async (tx) => {
      await actAs(tx, ids.outsider, async () => {
        for (const table of tables.filter((t) => t !== 'sms_sessions')) expect(await count(tx, table), table).toBe(0)
      })
    })
  })

  it('lets nobody run the internal functions, and anonymous users run nothing at all', async () => {
    const { rows } = await db.query<{ name: string; anon: boolean; staff: boolean }>(`
      select p.proname as name, has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as staff
      from pg_proc p where p.pronamespace = 'public'::regnamespace`)
    expect(rows.filter((r) => r.anon)).toEqual([])
    expect(rows.filter((r) => r.staff).map((r) => r.name).sort()).toEqual([
      'dashboard_summary', 'register_mother', 'report_summary', 'scheduler_status',
    ])
  })

  it('gives signed-in users no right to delete or truncate anything', async () => {
    const { rows } = await db.query(`
      select table_name, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type in ('DELETE', 'TRUNCATE')`)
    expect(rows).toEqual([])
  })
})

describe('facility isolation', () => {
  it('shows a health worker only the records of their own facility', async () => {
    await inRollback(db, async (tx) => {
      await actAs(tx, ids.workerA, async () => {
        const { rows } = await tx.query<{ full_name: string }>('select full_name from public.mothers')
        expect(rows).toEqual([{ full_name: 'Mother A' }])
        expect(await count(tx, 'appointments')).toBe(1)
        expect(await count(tx, 'message_logs')).toBe(1)
        expect(await count(tx, 'scheduled_messages')).toBe(1)
        expect((await tx.query(`select 1 from public.mothers where id = $1`, [ids.motherB])).rows).toEqual([])
      })
    })
  })

  it('counts only visible records in the overview and in reports', async () => {
    await inRollback(db, async (tx) => {
      await actAs(tx, ids.workerA, async () => {
        const { s } = await one<{ s: { mothers: { total: number }; messages: { received: number } } }>(
          tx, 'select public.dashboard_summary() as s')
        expect(s.mothers.total).toBe(1)
        expect(s.messages.received).toBe(1)
        const { r } = await one<{ r: { mothers_total: number } }>(
          tx, 'select public.report_summary(current_date - 6, current_date + 1, $1) as r', [ids.facilityB])
        expect(r.mothers_total).toBe(0)
      })
    })
  })

  it('refuses changes to another facility', async () => {
    await inRollback(db, async (tx) => {
      await actAs(tx, ids.workerA, async () => {
        const update = await tx.query(`update public.mothers set full_name = 'Changed' where id = $1`, [ids.motherB])
        expect(update.affectedRows).toBe(0)
      })
      const attempts = [
        `insert into public.mothers (facility_id, full_name, phone) values ('${ids.facilityB}', 'Someone', '+254700000050')`,
        `update public.mothers set facility_id = '${ids.facilityB}' where id = '${ids.motherA}'`,
        `insert into public.appointments (mother_id, facility_id, scheduled_at) values ('${ids.motherB}', '${ids.facilityA}', now() + interval '2 days')`,
        `insert into public.pregnancies (mother_id, due_date, due_date_basis) values ('${ids.motherB}', current_date + 90, 'ultrasound')`,
        `insert into public.consent_events (mother_id, event_type, channel, recorded_by) values ('${ids.motherB}', 'opt_in', 'dashboard', '${ids.workerA}')`,
      ]
      for (const sql of attempts) {
        const error = await expectError(tx, () => actAs(tx, ids.workerA, () => tx.query(sql)))
        expect(error.code, sql).toBe('42501')
      }
    })
  })

  it('lets an administrator see every facility and move a mother', async () => {
    await inRollback(db, async (tx) => {
      await actAs(tx, ids.admin, async () => {
        expect(await count(tx, 'mothers')).toBe(2)
        expect(await count(tx, 'message_logs')).toBe(3)
        const moved = await tx.query(`update public.mothers set facility_id = $1 where id = $2`, [ids.facilityB, ids.motherA])
        expect(moved.affectedRows).toBe(1)
      })
      await actAs(tx, ids.workerA, async () => expect(await count(tx, 'mothers')).toBe(0))
    })
  })

  it('keeps maternal records away from content reviewers', async () => {
    await inRollback(db, async (tx) => {
      await actAs(tx, ids.reviewer, async () => {
        for (const table of ['mothers', 'appointments', 'message_logs', 'scheduled_messages', 'consent_events', 'audit_logs']) {
          expect(await count(tx, table), table).toBe(0)
        }
      })
    })
  })

  it('shows messages from unregistered numbers to administrators only', async () => {
    await inRollback(db, async (tx) => {
      const unknown = `select 1 from public.message_logs where mother_id is null`
      await actAs(tx, ids.workerA, async () => expect((await tx.query(unknown)).rows).toHaveLength(0))
      await actAs(tx, ids.admin, async () => expect((await tx.query(unknown)).rows).toHaveLength(1))
    })
  })
})

describe('staff accounts', () => {
  it('stops people from raising their own access', async () => {
    await inRollback(db, async (tx) => {
      for (const change of [`role = 'admin'`, `facility_id = '${ids.facilityB}'`, `must_change_password = true`]) {
        const error = await expectError(tx, () =>
          actAs(tx, ids.workerA, () => tx.query(`update public.profiles set ${change} where id = '${ids.workerA}'`)))
        expect(error.hint, change).toBe('PROFILE_ADMIN_ONLY')
      }
      const insert = await expectError(tx, () => actAs(tx, ids.workerA, () => tx.query(
        `insert into public.profiles (id, full_name, email, role) values ('${ids.outsider}', 'Friend', 'f@example.org', 'admin')`)))
      expect(insert.code).toBe('42501')
    })
  })

  it('lets people correct their own name but not a colleague’s', async () => {
    await inRollback(db, async (tx) => {
      await actAs(tx, ids.workerA, async () => {
        expect((await tx.query(`update public.profiles set full_name = 'New Name' where id = $1`, [ids.workerA])).affectedRows).toBe(1)
        expect((await tx.query(`update public.profiles set full_name = 'New Name' where id = $1`, [ids.admin])).affectedRows).toBe(0)
      })
    })
  })

  it('cuts off a suspended user immediately', async () => {
    await inRollback(db, async (tx) => {
      await actAs(tx, ids.admin, () => tx.query(`update public.profiles set status = 'suspended' where id = $1`, [ids.workerA]))
      await actAs(tx, ids.workerA, async () => {
        expect(await count(tx, 'mothers')).toBe(0)
        expect(await count(tx, 'facilities')).toBe(0)
      })
    })
  })

  it('stops an administrator from locking everyone out', async () => {
    await inRollback(db, async (tx) => {
      for (const change of [`status = 'suspended'`, `role = 'content_reviewer'`]) {
        const error = await expectError(tx, () =>
          actAs(tx, ids.admin, () => tx.query(`update public.profiles set ${change} where id = '${ids.admin}'`)))
        expect(error.hint).toBe('PROFILE_SELF_CHANGE')
      }
    })
  })

  it('clears the temporary-password flag only when the password changes', async () => {
    await inRollback(db, async (tx) => {
      await tx.query(`update public.profiles set must_change_password = true where id = $1`, [ids.workerA])
      const flag = () => one<{ f: boolean }>(tx, `select must_change_password as f from public.profiles where id = $1`, [ids.workerA])
      await tx.query(`update auth.users set email = 'other@example.org' where id = $1`, [ids.workerA])
      expect((await flag()).f).toBe(true)
      await tx.query(`update auth.users set encrypted_password = 'y' where id = $1`, [ids.workerA])
      expect((await flag()).f).toBe(false)
    })
  })
})

describe('configuration and audit trail', () => {
  it('lets only administrators change settings and facilities', async () => {
    await inRollback(db, async (tx) => {
      await actAs(tx, ids.workerA, async () => {
        expect((await tx.query(`update public.system_settings set demo_mode = false`)).affectedRows).toBe(0)
        expect((await tx.query(`update public.facilities set phone = '+254700000999'`)).affectedRows).toBe(0)
      })
      await actAs(tx, ids.admin, async () => {
        expect((await tx.query(`update public.system_settings set demo_mode = false`)).affectedRows).toBe(1)
      })
      const error = await expectError(tx, () => actAs(tx, ids.workerA, () => tx.query(`insert into public.facilities (name) values ('Mine')`)))
      expect(error.code).toBe('42501')
    })
  })

  it('records who changed what, without copying personal details', async () => {
    await inRollback(db, async (tx) => {
      await actAs(tx, ids.workerA, () => tx.query(
        `update public.mothers set full_name = 'Secret Name', phone = '+254711222333', preferred_language = 'sw' where id = $1`, [ids.motherA]))
      const row = await one<{ actor_name: string; facility_id: string; changed_fields: string[]; details: object }>(
        tx, `select * from public.audit_logs order by id desc limit 1`)
      expect(row).toMatchObject({
        actor_name: 'Worker A', facility_id: ids.facilityA, action: 'updated', entity: 'mothers',
        changed_fields: ['full_name', 'phone', 'preferred_language'],
        details: { preferred_language: { from: 'en', to: 'sw' } },
      })
      expect(JSON.stringify(row)).not.toMatch(/Secret Name|711222333/)
    })
  })

  it('shows staff the activity of their own facility, and nobody can write it', async () => {
    await inRollback(db, async (tx) => {
      await actAs(tx, ids.workerA, async () => {
        const { rows } = await tx.query<{ facility_id: string }>('select distinct facility_id from public.audit_logs')
        expect(rows).toEqual([{ facility_id: ids.facilityA }])
      })
      const error = await expectError(tx, () => actAs(tx, ids.admin, () => tx.query(`update public.audit_logs set actor_name = 'x'`)))
      expect(error.code).toBe('42501')
    })
  })
})
