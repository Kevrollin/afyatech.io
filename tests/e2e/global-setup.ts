import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { FullConfig } from '@playwright/test'
import { required } from '../../scripts/lib.ts'
import { createFixture, type Person } from '../support/fixture.ts'
import { FIXTURE_FILE, statePath } from './state.ts'

/** Creates the test records, and one signed-in browser state for each person. */
export default async function setup(config: FullConfig) {
  const { fixture, sessions, cleanUp } = await createFixture('e2e')
  mkdirSync(dirname(FIXTURE_FILE), { recursive: true })
  writeFileSync(FIXTURE_FILE, JSON.stringify(fixture))

  // supabase-js keeps the session under this name in the storage of the page.
  const name = `sb-${new URL(required('VITE_SUPABASE_URL')).hostname.split('.')[0]}-auth-token`
  const origin = config.projects[0]!.use.baseURL!
  for (const [person, session] of Object.entries(sessions)) {
    writeFileSync(statePath(person as Person), JSON.stringify({ cookies: [], origins: [{ origin, localStorage: [{ name, value: JSON.stringify(session) }] }] }))
  }
  return async () => {
    rmSync(dirname(FIXTURE_FILE), { recursive: true, force: true })
    await cleanUp()
  }
}
