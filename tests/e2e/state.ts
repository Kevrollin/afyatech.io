import { resolve } from 'node:path'
import type { Person } from '../support/fixture.ts'

// Exists only during a run: the accounts are deleted afterwards.
const folder = resolve(import.meta.dirname, '../../node_modules/.cache/e2e')
export const FIXTURE_FILE = resolve(folder, 'fixture.json')
export const statePath = (person: Person) => resolve(folder, `${person}.json`)
