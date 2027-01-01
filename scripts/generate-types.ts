// Writes the TypeScript types of the live database, used by the dashboard and the Edge Functions.
//   npm run db:types
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fail, root, run } from './lib.ts'

const target = 'supabase/functions/_shared/database.types.ts'

const types = run('supabase gen types --remote --lang typescript')
if (types.status !== 0 || !types.stdout.includes('export type Database')) fail(`Supabase gave no types:\n${types.stderr}`)
writeFileSync(join(root, target), `// Generated from the live database with "npm run db:types". Do not edit by hand.\n${types.stdout}`)
run(`deno fmt --quiet --no-semicolons --single-quote --line-width 120 ${target}`)
console.log(`Updated ${target}`)
