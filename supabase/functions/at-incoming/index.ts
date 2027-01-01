import { withSupabase } from '@supabase/server'
import type { Database } from '../_shared/database.types.ts'
import { HttpError, json, respond, sameSecret } from '../_shared/http.ts'
import { receiveSms } from '../_shared/inbound.ts'
import { maskPhone } from '../_shared/phone.ts'
import { createAfricasTalkingProvider } from '../_shared/providers/africastalking.ts'
import { africasTalkingConfig } from '../_shared/providers/index.ts'
import { loadSettings } from '../_shared/store.ts'

const env = (name: string) => Deno.env.get(name)

/**
 * Receives incoming SMS from Africa's Talking as a form post with the fields from, to, text, date, id
 * and linkId. The provider does not sign its requests, so the callback address carries a secret token.
 */
export default {
  fetch: withSupabase<Database>({ auth: 'none', cors: 'disabled' }, (request, { supabaseAdmin }) =>
    respond(async () => {
      if (request.method !== 'POST') throw new HttpError(405, 'METHOD', 'Use POST.')
      if (!(await sameSecret(new URL(request.url).searchParams.get('token'), env('AT_WEBHOOK_TOKEN')))) {
        console.warn('at-incoming: request refused, wrong or missing token')
        throw new HttpError(401, 'UNAUTHORISED', 'Not authorised.')
      }
      const config = africasTalkingConfig(env)
      if (!config) throw new HttpError(503, 'NOT_CONFIGURED', "Africa's Talking is not configured.")

      const form = await request.formData().catch(() => null)
      const field = (name: string) => String(form?.get(name) ?? '').trim()
      const from = field('from')
      const text = field('text')
      if (!from || from.length > 20) throw new HttpError(400, 'INVALID_INPUT', 'The field "from" is missing or too long.')

      const id = field('id') || (await fingerprint([from, field('to'), field('date'), text]))
      const result = await receiveSms(supabaseAdmin, createAfricasTalkingProvider(config), await loadSettings(supabaseAdmin), {
        from, text: text.slice(0, 1600), providerMessageId: id.slice(0, 120),
        metadata: { from: maskPhone(from), to: field('to').slice(0, 20), date: field('date').slice(0, 40), environment: config.environment },
      })
      return json({ received: true, duplicate: result.duplicate })
    })),
}

/** Stands in for a missing message ID, so that repeats are still recognised. */
async function fingerprint(parts: string[]): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('\u0000')))
  return `hash-${[...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`
}
