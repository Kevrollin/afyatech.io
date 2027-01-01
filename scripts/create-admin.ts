// Creates the first administrator. Sign-up is off, so this is the only way in to a new system.
//   npm run admin:create -- --email=you@example.org --name="Your Name"
// It needs the secret key in .env, which only the owner of the Supabase project has.
import { temporaryPassword } from '../supabase/functions/_shared/password.ts'
import { adminClient, fail, loadEnv, must, option } from './lib.ts'

loadEnv()
const email = option('email')?.trim().toLowerCase()
const fullName = option('name')?.trim()
if (!email || !/^\S+@\S+\.\S+$/.test(email) || !fullName) {
  fail('Usage: npm run admin:create -- --email=you@example.org --name="Your Name"')
}

const db = adminClient()
const admins = must(await db.from('profiles').select('id').eq('role', 'admin').eq('status', 'active'), 'Looking for administrators')
if (admins.length > 0 && !process.argv.includes('--force')) {
  fail('An administrator already exists. Add further users in the dashboard under Settings > Staff accounts.\nIf nobody can sign in any more, run the command again with --force.')
}

const password = temporaryPassword()
const created = await db.auth.admin.createUser({ email, password, email_confirm: true })
if (created.error) fail(`Creating the account failed: ${created.error.message}`)
const profile = await db.from('profiles').insert({
  id: created.data.user.id, email, full_name: fullName, role: 'admin', must_change_password: true,
})
if (profile.error) {
  await db.auth.admin.deleteUser(created.data.user.id)
  fail(`Creating the profile failed: ${profile.error.message}`)
}

console.log(`
Administrator created: ${email}
Temporary password:    ${password}

It is shown only once. You choose your own password when you first sign in.
`)
