import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PGlite, type Results, type Transaction } from '@electric-sql/pglite'

const migrationsDir = resolve(import.meta.dirname, '../../supabase/migrations')

/** A fresh in-process Postgres with every migration applied. */
export async function createTestDatabase(): Promise<PGlite> {
  const db = new PGlite()
  await db.exec(readFileSync(resolve(import.meta.dirname, 'supabase-stubs.sql'), 'utf8'))
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort()) {
    const sql = readFileSync(resolve(migrationsDir, file), 'utf8')
      // The stubs already provide what these extensions would create.
      .replace(/^create extension .*;$/gm, '')
    try {
      await db.exec(sql)
    } catch (error) {
      const { message, position, where, detail } = error as Record<string, string>
      const line = position ? sql.slice(0, Number(position)).split('\n').length : '?'
      throw new Error(`${file}, line ${line}: ${message} ${detail ?? ''} ${where ?? ''}`, { cause: error })
    }
  }
  return db
}

export type Row = Record<string, unknown>
type Queryable = Pick<Transaction, 'query' | 'exec'>

/** Runs a block as a signed-in user, the way the Data API does. */
export async function actAs<T>(tx: Queryable, userId: string | null, run: () => Promise<T>): Promise<T> {
  const claims = userId ? JSON.stringify({ sub: userId, role: 'authenticated' }) : ''
  await tx.query(`select set_config('request.jwt.claims', $1, true)`, [claims])
  await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
  const result = await run()
  // Not in a "finally": after an SQL error the transaction refuses every statement anyway.
  await tx.exec('reset role')
  await tx.query(`select set_config('request.jwt.claims', '', true)`)
  return result
}

/** Runs a statement that is expected to fail and gives back the error, keeping the transaction usable. */
export async function expectError(tx: Queryable, run: () => Promise<unknown>): Promise<{ code: string; message: string; hint?: string }> {
  await tx.exec('savepoint before_error')
  try {
    await run()
  } catch (error) {
    await tx.exec('rollback to savepoint before_error')
    await tx.exec('reset role')
    return error as { code: string; message: string; hint?: string }
  }
  throw new Error('Expected the statement to fail, but it succeeded.')
}

/** Every test runs in a transaction that is rolled back, so tests cannot affect each other. */
export async function inRollback(db: PGlite, run: (tx: Transaction) => Promise<void>): Promise<void> {
  await db.transaction(async (tx) => {
    await run(tx)
    await tx.rollback()
  })
}

export async function one<T extends Row>(tx: Queryable, sql: string, params: unknown[] = []): Promise<T> {
  const result = (await tx.query(sql, params)) as Results<T>
  if (!result.rows[0]) throw new Error(`No row returned by: ${sql}`)
  return result.rows[0]
}

export const ids = {
  facilityA: 'aaaaaaaa-0000-4000-8000-000000000001',
  facilityB: 'bbbbbbbb-0000-4000-8000-000000000001',
  admin: '00000000-0000-4000-8000-0000000000a1',
  workerA: '00000000-0000-4000-8000-0000000000a2',
  workerB: '00000000-0000-4000-8000-0000000000b2',
  reviewer: '00000000-0000-4000-8000-0000000000c3',
  outsider: '00000000-0000-4000-8000-0000000000d4',
  motherA: 'aaaaaaaa-0000-4000-8000-0000000000f1',
  motherB: 'bbbbbbbb-0000-4000-8000-0000000000f1',
} as const

/** Two facilities, four staff accounts, one account without a profile, and one mother at each facility. */
export async function seedBasics(db: PGlite): Promise<void> {
  await db.exec(`
    insert into auth.users (id, email, encrypted_password)
    select id::uuid, email, 'x' from (values
      ('${ids.admin}', 'admin@example.org'), ('${ids.workerA}', 'worker.a@example.org'),
      ('${ids.workerB}', 'worker.b@example.org'), ('${ids.reviewer}', 'reviewer@example.org'),
      ('${ids.outsider}', 'outsider@example.org')
    ) v(id, email);
    insert into public.facilities (id, name, location, phone) values
      ('${ids.facilityA}', 'Facility A', 'Town A', '+254700000901'),
      ('${ids.facilityB}', 'Facility B', 'Town B', '+254700000902');
    insert into public.profiles (id, full_name, email, role, facility_id) values
      ('${ids.admin}', 'Test Admin', 'admin@example.org', 'admin', null),
      ('${ids.workerA}', 'Worker A', 'worker.a@example.org', 'health_worker', '${ids.facilityA}'),
      ('${ids.workerB}', 'Worker B', 'worker.b@example.org', 'health_worker', '${ids.facilityB}'),
      ('${ids.reviewer}', 'Test Reviewer', 'reviewer@example.org', 'content_reviewer', null);
    insert into public.mothers (id, facility_id, full_name, phone) values
      ('${ids.motherA}', '${ids.facilityA}', 'Mother A', '+254700000001'),
      ('${ids.motherB}', '${ids.facilityB}', 'Mother B', '+254700000002');
  `)
}
