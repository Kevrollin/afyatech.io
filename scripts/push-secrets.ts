// Copies the server-side secrets from .env to the Edge Functions of the linked Supabase project.
//   npm run secrets:push
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fail, loadEnv, run } from './lib.ts'

// Only these leave the computer. Supabase provides its own keys to the functions.
const NAMES = ['AT_ENV', 'AT_USERNAME', 'AT_API_KEY', 'AT_SENDER_ID', 'SMS_PROVIDER', 'AT_WEBHOOK_TOKEN', 'CRON_SECRET']

loadEnv()
const filled = NAMES.filter((name) => process.env[name]?.trim())
for (const name of ['AT_WEBHOOK_TOKEN', 'CRON_SECRET']) {
  if ((process.env[name]?.trim().length ?? 0) < 32) fail(`${name} must be a random value of at least 32 characters.`)
}
if (process.env.SMS_PROVIDER === 'africastalking' && !process.env.AT_API_KEY?.trim()) {
  fail('SMS_PROVIDER is africastalking, but AT_API_KEY is empty.')
}

// A file, because command line arguments are visible to other programs. Removed in every case.
const folder = mkdtempSync(join(tmpdir(), 'afyatech-'))
try {
  const file = join(folder, 'secrets.env')
  writeFileSync(file, filled.map((name) => `${name}=${process.env[name]!.trim()}`).join('\n'), { mode: 0o600 })
  const result = run(`supabase secrets set --env-file "${file}" --yes`)
  if (result.status !== 0) fail(`Supabase refused the secrets:\n${result.stderr || result.stdout}`)
} finally {
  rmSync(folder, { recursive: true, force: true })
}
console.log(`Set for the Edge Functions: ${filled.join(', ')}`)
const empty = NAMES.filter((name) => !filled.includes(name))
if (empty.length) console.log(`Left alone, because they are empty in .env: ${empty.join(', ')}`)
