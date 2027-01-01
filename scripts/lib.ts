import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../supabase/functions/_shared/database.types.ts'

export const root = resolve(import.meta.dirname, '..')

/** Loads .env from the project root. Values that are already set in the shell win. */
export function loadEnv(): void {
  try {
    process.loadEnvFile(resolve(root, '.env'))
  } catch {
    fail('No .env file found. Copy .env.example to .env and fill it in.')
  }
}

export function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) fail(`${name} is empty in .env.`)
  return value
}

export function fail(message: string): never {
  console.error(`\n${message}\n`)
  process.exit(1)
}

/** Full access to the database. Only for scripts on your own computer, never for the browser. */
export function adminClient() {
  return createClient<Database>(required('VITE_SUPABASE_URL'), required('SUPABASE_SECRET_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/** What a browser would use: the publishable key and nothing else. */
export function publicClient() {
  return createClient<Database>(required('VITE_SUPABASE_URL'), required('VITE_SUPABASE_PUBLISHABLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/** Stops the script on a failed call, with the message of the database. */
export function must<T>(result: { data: T; error: { message: string } | null }, action: string): NonNullable<T> {
  if (result.error || result.data === null || result.data === undefined) fail(`${action} failed: ${result.error?.message ?? 'no data'}`)
  return result.data
}

/** The value of a command line option such as --name=value. */
export function option(name: string): string | undefined {
  const prefix = `--${name}=`
  return process.argv.find((argument) => argument.startsWith(prefix))?.slice(prefix.length)
}

/** Runs a command line tool of the project, such as "supabase functions deploy". */
export function run(command: string) {
  return spawnSync(`npx --no-install ${command}`, { cwd: root, shell: true, encoding: 'utf8', maxBuffer: 20_000_000 })
}
