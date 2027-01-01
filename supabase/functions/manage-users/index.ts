import { withSupabase } from '@supabase/server'
import { z } from 'zod'
import type { Database } from '../_shared/database.types.ts'
import { check, unwrapMaybe } from '../_shared/db.ts'
import { HttpError, json, readBody, requireStaff, respond } from '../_shared/http.ts'
import { temporaryPassword } from '../_shared/password.ts'

const Body = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create'),
    email: z.email().max(254).transform((email) => email.toLowerCase()),
    fullName: z.string().trim().min(2).max(120),
    role: z.enum(['admin', 'health_worker', 'content_reviewer']),
    facilityId: z.uuid().nullable(),
  }),
  z.object({ action: z.literal('reset-password'), userId: z.uuid() }),
  z.object({ action: z.literal('set-status'), userId: z.uuid(), status: z.enum(['active', 'suspended']) }),
])

/** Ten years: Supabase Auth has no "for ever". */
const BANNED = '87600h'

/** Staff accounts. Only administrators, and only through this function: public sign-up is off. */
export default {
  fetch: withSupabase<Database>({ auth: 'user' }, (request, { supabase, supabaseAdmin, userClaims }) =>
    respond(async () => {
      const body = await readBody(request, Body)
      const caller = await requireStaff(supabase, userClaims?.id, ['admin'])

      if (body.action === 'create') {
        if (body.role === 'health_worker' && !body.facilityId) throw new HttpError(400, 'INVALID_INPUT', 'Choose a facility for the health worker.')
        const password = temporaryPassword()
        const created = await supabaseAdmin.auth.admin.createUser({ email: body.email, password, email_confirm: true })
        if (created.error) {
          if (created.error.code === 'email_exists') throw new HttpError(409, 'EMAIL_EXISTS', 'An account with this email address already exists.')
          throw created.error
        }
        // Written with the administrator's own rights, so that the audit trail shows who did it.
        const profile = await supabase.from('profiles').insert({
          id: created.data.user.id, email: body.email, full_name: body.fullName, role: body.role,
          facility_id: body.role === 'content_reviewer' ? null : body.facilityId, must_change_password: true, created_by: caller.id,
        })
        if (profile.error) {
          // Without a profile the account would be useless, and the address could not be used again.
          const removed = await supabaseAdmin.auth.admin.deleteUser(created.data.user.id)
          if (removed.error) console.error('Could not remove the account without a profile', removed.error)
          check(profile)
        }
        return json({ userId: created.data.user.id, temporaryPassword: password })
      }

      if (body.userId === caller.id) throw new HttpError(409, 'OWN_ACCOUNT', 'You cannot do this to your own account.')
      const target = unwrapMaybe(await supabase.from('profiles').select('id').eq('id', body.userId).maybeSingle())
      if (!target) throw new HttpError(404, 'NOT_FOUND', 'This account was not found.')

      if (body.action === 'reset-password') {
        const password = temporaryPassword()
        const { error } = await supabaseAdmin.auth.admin.updateUserById(body.userId, { password })
        if (error) throw error
        // After the password, because changing the password clears this flag.
        check(await supabase.from('profiles').update({ must_change_password: true }).eq('id', body.userId))
        return json({ userId: body.userId, temporaryPassword: password })
      }

      // The profile is what the access rules look at, so it takes effect at once. The ban then also
      // ends the session.
      check(await supabase.from('profiles').update({ status: body.status }).eq('id', body.userId))
      const { error } = await supabaseAdmin.auth.admin.updateUserById(body.userId, {
        ban_duration: body.status === 'suspended' ? BANNED : 'none',
      })
      if (error) throw error
      return json({ userId: body.userId, status: body.status })
    })),
}
