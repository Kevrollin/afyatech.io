// Measures how fast the hosted system answers, against the targets in docs/TESTING.md (NFR-011).
//   npm run measure
// Takes about a minute. It works with test records of its own and removes them again.
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../supabase/functions/_shared/database.types.ts'
import { createFixture, newPhone } from '../tests/support/fixture.ts'
import { adminClient, must, required } from './lib.ts'

const { fixture, cleanUp } = await createFixture('live')
const url = required('VITE_SUPABASE_URL')
const key = required('VITE_SUPABASE_PUBLISHABLE_KEY')
const region = process.env.VITE_SUPABASE_REGION?.trim()
const service = adminClient()
/** The administrator sees the records of every facility, so the lists have their full length. */
const dashboard = createClient<Database>(url, key, { accessToken: async () => fixture.users.admin.token })

async function timed(run: () => PromiseLike<{ error?: unknown }>): Promise<number> {
  const started = performance.now()
  const { error } = await run()
  if (error) throw error
  return Math.round(performance.now() - started)
}

/** One SMS from the arrival to the stored and returned answer. */
const sms = (phone: string, text: string) => timed(async () => {
  const response = await fetch(`${url}/functions/v1/sms-simulator${region ? `?forceFunctionRegion=${region}` : ''}`, {
    method: 'POST', body: JSON.stringify({ phone, text }), signal: AbortSignal.timeout(30_000),
    headers: { authorization: `Bearer ${fixture.users.workerA.token}`, apikey: key, 'content-type': 'application/json' },
  })
  return { error: response.ok ? undefined : new Error(`The function answered with ${response.status}.`) }
})

const today = new Date().toISOString().slice(0, 10)
const monthAgo = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10)
const pages: (() => PromiseLike<{ error: unknown }>)[] = [
  () => dashboard.rpc('dashboard_summary'),
  () => dashboard.from('mothers').select('*, facility:facilities(name)', { count: 'exact' }).order('created_at', { ascending: false }).range(0, 24),
  () => dashboard.from('appointments').select('*, mother:mothers(full_name)', { count: 'exact' }).order('scheduled_at').range(0, 24),
  () => dashboard.from('message_logs').select('*, mother:mothers(full_name)', { count: 'exact' }).order('created_at', { ascending: false }).range(0, 24),
  () => dashboard.rpc('report_summary', { p_from: monthAgo, p_to: today }),
]

let missed = 0
function report(name: string, times: number[], target: number) {
  const sorted = times.toSorted((a, b) => a - b)
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]!
  const met = at(0.95) <= target
  if (!met) missed++
  console.log(`${name.padEnd(46)} ${String(times.length).padStart(5)} ${`${at(0.5)} ms`.padStart(9)} ${`${at(0.95)} ms`.padStart(9)} ${`${sorted.at(-1)} ms`.padStart(9)} ${`${target} ms`.padStart(9)}  ${met ? 'met' : 'MISSED'}`)
}

try {
  const phones = Array.from({ length: 10 }, newPhone)
  const crowd = must(await service.from('mothers').insert(phones.map((phone, i) => ({ full_name: `Test Mother ${i + 1}`, phone, facility_id: fixture.facilityA }))).select('id'), 'Creating mothers')
  must(await service.from('consent_events').insert(crowd.map(({ id }) => ({ mother_id: id, event_type: 'opt_in' as const, channel: 'dashboard' as const }))).select('id'), 'Recording consent')
  // Without these, the first call would also measure how long the functions take to wake up.
  await sms(fixture.motherA.phone, 'HELP')
  await Promise.all(pages.map((page) => timed(page)))

  const single: number[] = []
  for (let i = 0; i < 36; i++) single.push(await sms(fixture.motherA.phone, ['MENU', '1', '2', '3', '4', 'HELP'][i % 6]!))
  const lists: number[] = []
  for (let i = 0; i < 40; i++) lists.push(await timed(pages[i % pages.length]!))
  const together: number[] = []
  for (let round = 0; round < 3; round++) together.push(...await Promise.all(phones.map((phone) => sms(phone, 'MENU'))))

  const count = async (table: 'mothers' | 'appointments' | 'message_logs') => (await dashboard.from(table).select('*', { count: 'exact', head: true })).count
  console.log(`\nRecords in the database: ${await count('mothers')} mothers, ${await count('appointments')} appointments, ${await count('message_logs')} messages\n`)
  console.log(`${''.padEnd(46)} calls    median 95% within  slowest    target`)
  report('One SMS at a time, until it is answered', single, 3000)
  report('Ten mothers texting at the same moment', together, 5000)
  report('Data of a dashboard page', lists, 2000)
} finally {
  await cleanUp()
}
process.exit(missed ? 1 : 0)
