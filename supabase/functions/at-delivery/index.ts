import { withSupabase } from '@supabase/server'
import type { Database } from '../_shared/database.types.ts'
import { unwrap } from '../_shared/db.ts'
import { HttpError, json, respond, sameSecret } from '../_shared/http.ts'
import { describeReport, mapDeliveryStatus } from '../_shared/providers/africastalking.ts'
import { africasTalkingConfig } from '../_shared/providers/index.ts'

const env = (name: string) => Deno.env.get(name)

/**
 * Receives delivery reports from Africa's Talking. This is the only place where a message can become
 * "delivered". The callback address carries the same secret token as the one for incoming messages.
 */
export default {
  fetch: withSupabase<Database>({ auth: 'none', cors: 'disabled' }, (request, { supabaseAdmin }) =>
    respond(async () => {
      if (request.method !== 'POST') throw new HttpError(405, 'METHOD', 'Use POST.')
      if (!(await sameSecret(new URL(request.url).searchParams.get('token'), env('AT_WEBHOOK_TOKEN')))) {
        console.warn('at-delivery: request refused, wrong or missing token')
        throw new HttpError(401, 'UNAUTHORISED', 'Not authorised.')
      }
      const form = await request.formData().catch(() => null)
      const field = (name: string) => String(form?.get(name) ?? '').trim()
      const id = field('id')
      const status = field('status')
      if (!id || id.length > 120 || !status || status.length > 60) {
        throw new HttpError(400, 'INVALID_INPUT', 'The fields "id" and "status" are required.')
      }

      const mapped = mapDeliveryStatus(status)
      const reason = field('failureReason').slice(0, 60)
      const environment = africasTalkingConfig(env)?.environment ?? 'sandbox'
      const result = unwrap(await supabaseAdmin.rpc('apply_delivery_report', {
        p_provider: 'africastalking', p_provider_message_id: id, p_status: mapped, p_provider_status: status,
        p_error_message: mapped === 'failed' ? describeReport(status, reason, environment) : undefined,
        p_payload: { network: field('networkCode').slice(0, 20), retries: field('retryCount').slice(0, 5), reason, environment },
      }).single())
      return json({ received: true, duplicate: !result.is_new, matched: result.matched })
    })),
}
