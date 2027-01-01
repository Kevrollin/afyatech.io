import type { TestProject } from 'vitest/node'
import { loadEnv, required } from '../../scripts/lib.ts'
import { createFixture, type Fixture } from '../support/fixture.ts'

export interface LiveFixture extends Fixture {
  url: string
  publishableKey: string
}

declare module 'vitest' {
  interface ProvidedContext {
    live: LiveFixture
  }
}

export default async function setup(project: TestProject) {
  loadEnv()
  const { fixture, cleanUp } = await createFixture('live')
  project.provide('live', { ...fixture, url: required('VITE_SUPABASE_URL'), publishableKey: required('VITE_SUPABASE_PUBLISHABLE_KEY') })
  return cleanUp
}
