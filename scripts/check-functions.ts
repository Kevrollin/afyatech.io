// Type-checks every Edge Function with Deno, the runtime that Supabase uses.
//   npm run typecheck:functions
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { root, run } from './lib.ts'

const folder = join(root, 'supabase', 'functions')
const names = readdirSync(folder).filter((name) => existsSync(join(folder, name, 'index.ts')))
let failed = 0
for (const name of names) {
  const result = run(`deno check --config supabase/functions/${name}/deno.json supabase/functions/${name}/index.ts`)
  console.log(`${result.status === 0 ? 'ok    ' : 'FAILED'} ${name}`)
  if (result.status !== 0) {
    failed++
    console.log(result.stderr)
  }
}
process.exit(failed ? 1 : 0)
