import { withSupabase } from '@supabase/server'
import { z } from 'zod'
import type { Database } from '../_shared/database.types.ts'
import { check, unwrap, unwrapMaybe } from '../_shared/db.ts'
import { HttpError, json, readBody, requireStaff, respond, sameSecret } from '../_shared/http.ts'
import { createMessageLog } from '../_shared/outbound.ts'
import { outboundProvider } from '../_shared/providers/index.ts'
import { processReminders } from '../_shared/reminders.ts'
import { createReminderStore, loadSettings, sendableReviewStates } from '../_shared/store.ts'

const Body = z.object({ trigger: z.literal('cron').optional(), reminderId: z.uuid().optional() })

/**
 * Sends due reminders. Callers are the database scheduler, which proves itself with a secret, an
 * administrator who runs the scheduler by hand, or a staff member who sends one reminder early.
 */
export default {
  fetch: withSupabase<Database>({ auth: ['user', 'none'] }, (request, { supabase, supabaseAdmin, userClaims, authMode }) =>
    respond(async () => {
      let startedBy: string | undefined
      let reminderId: string | undefined

      if (authMode === 'user') {
        const body = await readBody(request, Body)
        reminderId = body.reminderId
        const caller = await requireStaff(supabase, userClaims?.id, reminderId ? ['admin', 'health_worker'] : ['admin'])
        startedBy = caller.id
        if (reminderId) {
          const reminder = unwrapMaybe(await supabase.from('scheduled_messages').select('status').eq('id', reminderId).maybeSingle())
          if (!reminder) throw new HttpError(404, 'NOT_FOUND', 'This reminder was not found.')
          if (reminder.status !== 'pending') throw new HttpError(409, 'ALREADY_HANDLED', 'This reminder has already been handled.')
        }
      } else if (!(await sameSecret(request.headers.get('x-cron-secret'), Deno.env.get('CRON_SECRET')))) {
        throw new HttpError(401, 'UNAUTHORISED', 'Not authorised.')
      }

      const run = unwrap(await supabaseAdmin.from('reminder_runs')
        .insert({ trigger: startedBy ? 'manual' : 'cron', started_by: startedBy }).select('id').single())
      const finish = async (values: Database['public']['Tables']['reminder_runs']['Update']) =>
        check(await supabaseAdmin.from('reminder_runs').update({ ...values, finished_at: new Date().toISOString() }).eq('id', run.id))

      try {
        const settings = await loadSettings(supabaseAdmin)
        const provider = outboundProvider((name) => Deno.env.get(name))
        const summary = await processReminders({
          store: createReminderStore(supabaseAdmin, sendableReviewStates(settings, provider.live)),
          provider, log: createMessageLog(supabaseAdmin), settings,
        }, { reminderId, sentBy: startedBy })
        await finish({ ...summary })
        return json({ runId: run.id, provider: provider.name, ...summary })
      } catch (error) {
        await finish({ error: error instanceof Error ? error.message.slice(0, 500) : 'Unknown error' })
        throw error
      }
    })),
}
