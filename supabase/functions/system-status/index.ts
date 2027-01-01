import { withSupabase } from '@supabase/server'
import { z } from 'zod'
import type { Database } from '../_shared/database.types.ts'
import { HttpError, json, readBody, requireStaff, respond } from '../_shared/http.ts'
import { checkConnection } from '../_shared/providers/africastalking.ts'
import { africasTalkingConfig } from '../_shared/providers/index.ts'

const Body = z.object({ action: z.enum(['status', 'test-connection']) })
const env = (name: string) => Deno.env.get(name)

/** Tells whether the SMS integration is configured. Answers with yes or no, never with a key or token. */
export default {
  fetch: withSupabase<Database>({ auth: 'user' }, (request, { supabase, userClaims }) =>
    respond(async () => {
      const { action } = await readBody(request, Body)
      await requireStaff(supabase, userClaims?.id, ['admin'])
      const config = africasTalkingConfig(env)

      if (action === 'test-connection') {
        if (!config) throw new HttpError(409, 'NOT_CONFIGURED', "Africa's Talking is not configured yet.")
        return json(await checkConnection(config))
      }
      return json({
        outboundProvider: env('SMS_PROVIDER')?.trim() === 'africastalking' ? 'africastalking' : 'simulator',
        africasTalking: {
          configured: config !== null,
          environment: config?.environment ?? null,
          senderIdSet: Boolean(config?.senderId),
          webhookTokenSet: Boolean(env('AT_WEBHOOK_TOKEN')),
        },
        cronSecretSet: Boolean(env('CRON_SECRET')),
      })
    })),
}
