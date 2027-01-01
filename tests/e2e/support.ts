import { readFileSync } from 'node:fs'
import { type BrowserContext, expect, type Locator, type Page, test as base } from '@playwright/test'
import { adminClient, loadEnv } from '../../scripts/lib.ts'
import type { Fixture, Person } from '../support/fixture.ts'
import { FIXTURE_FILE, statePath } from './state.ts'

export { expect }
export { newPhone } from '../support/fixture.ts'

loadEnv()
export const fixture = JSON.parse(readFileSync(FIXTURE_FILE, 'utf8')) as Fixture
/** Full access to the database, for preparing records and checking results. */
export const service = adminClient()

export function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message)
  return result.data as NonNullable<T>
}

interface Options {
  /** Who is signed in. Null for a visitor. */
  person: Person | null
  /** Messages in the browser console that belong to the test, such as a refused password. */
  expectedProblems: RegExp[]
}
interface Fixtures {
  watch: undefined
  /** Opens another browser window as somebody else. */
  windowOf: (person: Person | null) => Promise<Page>
}

/**
 * Remarks of Firefox and WebKit that are no problems of the dashboard: about a cookie of Cloudflare, which
 * carries the connections to Supabase, and about a live connection that ends because a test leaves the page.
 */
const HARMLESS = new RegExp([
  'Cookie “__cf_bm” has been rejected',
  'The connection to wss:.* was interrupted while the page was loading',
  'WebSocket is closed before the connection is established',
].join('|'))

/** Script errors, failed requests and blocked content fail the test, even when the page looks right. */
async function collectProblems(context: BrowserContext, problems: string[]) {
  await context.addInitScript(() => {
    // Firefox reports an error object without its text.
    const log = console.error
    console.error = (...parts: unknown[]) => log(...parts.map((part) => part instanceof Error ? `${part.name}: ${part.message}` : part))
    // Not every browser writes to its console what the security policy blocks.
    document.addEventListener('securitypolicyviolation', ({ effectiveDirective, blockedURI }) => {
      console.error(`Blocked by the security policy: ${effectiveDirective} ${blockedURI}`)
    })
  })
  context.on('weberror', (event) => problems.push(`Script error: ${event.error().message}`))
  context.on('console', (message) => {
    if (message.type() === 'error' && !HARMLESS.test(message.text())) problems.push(`Console: ${message.text()}`)
  })
}

export const test = base.extend<Options & Fixtures>({
  person: ['workerA', { option: true }],
  expectedProblems: [[], { option: true }],
  storageState: async ({ person }, use) => {
    await use(person ? statePath(person) : { cookies: [], origins: [] })
  },
  watch: [async ({ context, expectedProblems }, use) => {
    const problems: string[] = []
    await collectProblems(context, problems)
    await use(undefined)
    expect(problems.filter((problem) => !expectedProblems.some((expected) => expected.test(problem))), 'problems reported by the browser').toEqual([])
  }, { auto: true }],
  windowOf: async ({ browser, contextOptions, viewport }, use) => {
    const contexts: BrowserContext[] = []
    await use(async (person) => {
      const context = await browser.newContext({ ...contextOptions, viewport, storageState: person ? statePath(person) : { cookies: [], origins: [] } })
      contexts.push(context)
      return context.newPage()
    })
    await Promise.all(contexts.map((context) => context.close()))
  },
})

export async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

/** The short confirmation in the corner of the page. */
export const toast = (page: Page, text: string | RegExp): Locator => page.locator('[aria-live="polite"]').getByText(text)

/** A day relative to today in Kenya, as the date fields expect it. */
export const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Africa/Nairobi' })

/** Prepares a mother without clicking through the form. */
export async function addMother(options: { name: string; phone: string; facility?: string; consent?: boolean; language?: 'en' | 'sw' }) {
  const mother = must(await service.from('mothers').insert({
    full_name: options.name, phone: options.phone, facility_id: options.facility ?? fixture.facilityA, preferred_language: options.language ?? 'en',
  }).select('id').single())
  if (options.consent !== false) must(await service.from('consent_events').insert({ mother_id: mother.id, event_type: 'opt_in', channel: 'dashboard' }).select('id'))
  return mother.id
}

export async function addAppointment(motherId: string, offset: number, time = '09:00', facility = fixture.facilityA) {
  return must(await service.from('appointments').insert({
    mother_id: motherId, facility_id: facility, scheduled_at: `${day(offset)}T${time}:00+03:00`, type: 'antenatal_visit',
  }).select('id').single()).id
}

/** A white panel of the page, found by its heading. */
export const panel = (page: Page, title: string): Locator =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: title, level: 2, exact: true }) })

/** Opens the simulator for a phone number and waits until earlier messages are shown. */
export async function openSimulator(page: Page, target: { mother: string } | { phone: string }, earlierMessages: boolean) {
  await page.goto(`/simulator?${new URLSearchParams(target).toString()}`)
  if (earlierMessages) await expect(conversation(page).getByRole('listitem').first()).toBeVisible()
  else await expect(page.getByText('No messages with this number yet')).toBeVisible()
}
export const conversation = (page: Page) => page.getByRole('region', { name: 'Conversation' })

/** Presses one of the command buttons and gives the answer of the system: the first one, if there are several. */
export async function ask(page: Page, words: string, answers = 1): Promise<Locator> {
  const before = await conversation(page).getByRole('listitem').count()
  await page.getByRole('group', { name: 'Commands' }).getByRole('button', { name: words, exact: true }).click()
  await expect(conversation(page).getByRole('listitem')).toHaveCount(before + 1 + answers)
  await expect(page.getByText('Sending…')).toBeHidden()
  return conversation(page).getByRole('listitem').nth(before + 1)
}
