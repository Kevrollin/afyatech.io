import { randomBytes, randomInt } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Session } from '@supabase/supabase-js'
import { adminClient, loadEnv, publicClient } from '../../scripts/lib.ts'

const PEOPLE = ['admin', 'workerA', 'workerB', 'reviewer'] as const
export type Person = (typeof PEOPLE)[number]

export interface Fixture {
  /** Part of every name and address of this run. Everything that carries it is removed at the end. */
  tag: string
  password: string
  facilityA: string
  facilityB: string
  motherA: { id: string; phone: string }
  motherB: { id: string; phone: string }
  users: Record<Person, { id: string; email: string; token: string }>
}

const NOBODY = '00000000-0000-0000-0000-000000000000'
export const newPhone = () => `+2547000${randomInt(10_000, 99_999)}`

const ok = <T>(result: { data: T; error: { message: string } | null }): NonNullable<T> => {
  if (result.error || !result.data) throw new Error(`Test fixture: ${result.error?.message ?? 'no data'}`)
  return result.data
}

// One file for each run that has records in the project. It holds the number of the process.
const RUNS = resolve(import.meta.dirname, '../../node_modules/.cache/test-runs')
const isRunning = (pid: number) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

/** Removes the records of one run, with everything the tests added to them. */
async function removeRun(tag: string) {
  // The tag becomes a search pattern. Anything but a complete one could match other records.
  if (!/^(live|e2e)-[a-z0-9]{8,}$/.test(tag)) throw new Error(`Not the tag of a test run: "${tag}"`)
  const db = adminClient()
  const accounts = await db.auth.admin.listUsers({ perPage: 1000 })
  if (accounts.error) throw accounts.error
  // Tests may have added accounts and facilities of their own.
  const users = [NOBODY, ...accounts.data.users.filter(({ email }) => email?.startsWith(`${tag}-`)).map(({ id }) => id)]
  const places = [NOBODY, ...ok(await db.from('facilities').select('id').like('name', `%${tag}%`)).map(({ id }) => id)]
  const mothers = [NOBODY, ...ok(await db.from('mothers').select('id').in('facility_id', places)).map(({ id }) => id)]
  const messages = ok(await db.from('message_logs').select('id').or(`mother_id.in.(${mothers.join()}),sent_by.in.(${users.join()})`)).map(({ id }) => id)
  // In parts, because the ids travel in the address of the request.
  for (let i = 0; i < messages.length; i += 100) {
    const part = messages.slice(i, i + 100)
    ok(await db.from('webhook_events').delete().in('message_id', part).select('id'))
    ok(await db.from('message_logs').delete().in('id', part).select('id'))
  }
  ok(await db.from('mothers').delete().in('facility_id', places).select('id'))
  ok(await db.from('webhook_events').delete().like('dedupe_key', `${tag}%`).select('id'))
  const texts = ok(await db.from('message_templates').delete().in('created_by', users).select('id')).map(({ id }) => id)
  ok(await db.from('reminder_runs').delete().in('started_by', users).select('id'))
  ok(await db.from('audit_logs').delete().or(`actor_id.in.(${users.join()}),facility_id.in.(${places.join()}),entity_id.in.(${[...users, ...places, ...texts].join()})`).select('id'))
  await Promise.all(users.filter((id) => id !== NOBODY).map(async (id) => {
    const { error } = await db.auth.admin.deleteUser(id)
    if (error) throw error
  }))
  // Removing an account clears its name from the accounts it had created, which is logged as a change.
  ok(await db.from('audit_logs').delete().in('entity_id', users).select('id'))
  ok(await db.from('facilities').delete().in('id', places).select('id'))
  rmSync(resolve(RUNS, tag), { force: true })
}

/** A run that was stopped half-way could not clean up. The next one does it. */
async function removeInterruptedRuns() {
  for (const tag of existsSync(RUNS) ? readdirSync(RUNS) : []) {
    if (isRunning(Number(readFileSync(resolve(RUNS, tag), 'utf8')))) continue
    console.log(`Removing the records of the interrupted test run ${tag}.`)
    await removeRun(tag)
  }
}

/**
 * Creates two facilities, four accounts and two mothers in the hosted project, for one run of the
 * live or browser tests. "cleanUp" removes them again. Nothing else in the project is touched.
 */
export async function createFixture(kind: 'live' | 'e2e'): Promise<{ fixture: Fixture; sessions: Record<Person, Session>; cleanUp: () => Promise<void> }> {
  loadEnv()
  await removeInterruptedRuns()
  const db = adminClient()
  const tag = `${kind}-${Date.now().toString(36)}`
  const password = `Aa1-${randomBytes(12).toString('hex')}`
  mkdirSync(RUNS, { recursive: true })
  writeFileSync(resolve(RUNS, tag), String(process.pid))

  try {
    const facilities = ok(await db.from('facilities').insert([
      { name: `Test Clinic A ${tag}`, location: 'Test Town', phone: '+254700000911', opening_hours: 'Mon-Fri 8 AM - 5 PM' },
      { name: `Test Clinic B ${tag}`, location: 'Test Village', phone: '+254700000912' },
    ]).select('id'))
    const [facilityA, facilityB] = facilities.map(({ id }) => id) as [string, string]

    const roles = {
      admin: ['admin', null], workerA: ['health_worker', facilityA], workerB: ['health_worker', facilityB], reviewer: ['content_reviewer', null],
    } as const
    // Waits for all of them, also when one fails. Otherwise the clean-up could overtake the others.
    const accounts = await Promise.allSettled(PEOPLE.map(async (person) => {
      const [role, facility] = roles[person]
      const email = `${tag}-${person.toLowerCase()}@afyatech.example`
      const created = await db.auth.admin.createUser({ email, password, email_confirm: true })
      if (created.error) throw created.error
      const { id } = created.data.user
      ok(await db.from('profiles').insert({ id, email, full_name: `Test ${person}`, role, facility_id: facility }).select('id'))
      const { data, error } = await publicClient().auth.signInWithPassword({ email, password })
      if (error) throw error
      return [person, { id, email, session: data.session }] as const
    }))
    const signedIn = accounts.map((account) => {
      if (account.status === 'rejected') throw account.reason
      return account.value
    })

    const mothers = ok(await db.from('mothers').insert([
      { full_name: 'Test Mother A', phone: newPhone(), facility_id: facilityA },
      { full_name: 'Test Mother B', phone: newPhone(), facility_id: facilityB },
    ]).select('id, phone'))
    ok(await db.from('consent_events').insert(mothers.map((mother) => ({ mother_id: mother.id, event_type: 'opt_in' as const, channel: 'dashboard' as const }))).select('id'))

    return {
      fixture: {
        tag, password, facilityA, facilityB, motherA: mothers[0]!, motherB: mothers[1]!,
        users: Object.fromEntries(signedIn.map(([person, { id, email, session }]) => [person, { id, email, token: session.access_token }])) as Fixture['users'],
      },
      sessions: Object.fromEntries(signedIn.map(([person, { session }]) => [person, session])) as Record<Person, Session>,
      cleanUp: () => removeRun(tag),
    }
  } catch (error) {
    await removeRun(tag)
    throw error
  }
}
