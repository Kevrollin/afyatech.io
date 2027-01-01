import { withSupabase } from '@supabase/server'
import { z } from 'zod'
import type { Database } from '../_shared/database.types.ts'
import { unwrapMaybe } from '../_shared/db.ts'
import { HttpError, json, readBody, requireStaff, respond } from '../_shared/http.ts'
import { createMessageLog, sendSms } from '../_shared/outbound.ts'
import { outboundProvider } from '../_shared/providers/index.ts'
import { facilityValues, renderTemplate } from '../_shared/sms/templates.ts'
import { loadSettings, sendableReviewStates } from '../_shared/store.ts'

const Body = z.object({ motherId: z.uuid(), templateId: z.uuid() })

const BLOCKED = {
  opted_out: 'Not sent: the mother has opted out. She can restart messages by texting START and then YES.',
  declined: 'Not sent: the mother declined messages.',
  not_recorded: 'Not sent: no consent is recorded for this mother.',
}

/** Sends one approved message to one mother. Free text is not possible, so nothing unreviewed goes out. */
export default {
  fetch: withSupabase<Database>({ auth: 'user' }, (request, { supabase, supabaseAdmin, userClaims }) =>
    respond(async () => {
      const body = await readBody(request, Body)
      const caller = await requireStaff(supabase, userClaims?.id, ['admin', 'health_worker'])

      // Read with the caller's own rights: a mother at another facility is simply not found.
      const mother = unwrapMaybe(await supabase.from('mothers')
        .select('id, phone, status, consent_status, facility:facilities!inner(name, location, phone, opening_hours, opening_hours_sw)')
        .eq('id', body.motherId).maybeSingle())
      if (!mother) throw new HttpError(404, 'NOT_FOUND', 'This mother was not found.')
      if (mother.status !== 'active') throw new HttpError(409, 'INACTIVE', 'This record is inactive.')

      const [settings, provider] = [await loadSettings(supabaseAdmin), outboundProvider((name) => Deno.env.get(name))]
      const template = unwrapMaybe(await supabaseAdmin.from('message_templates').select('id, body, language, category')
        .eq('id', body.templateId).eq('is_published', true).neq('category', 'appointment_reminder')
        .in('review_status', sendableReviewStates(settings, provider.live)).maybeSingle())
      if (!template) throw new HttpError(409, 'NOT_APPROVED', 'This message is not approved and published.')

      const text = renderTemplate(template.body, facilityValues({
        name: mother.facility.name, location: mother.facility.location, phone: mother.facility.phone,
        openingHours: mother.facility.opening_hours, openingHoursSw: mother.facility.opening_hours_sw, noteEn: null, noteSw: null,
      }, template.language))
      if (!text) throw new HttpError(409, 'MISSING_DETAILS', 'The facility record lacks a detail that this message needs, such as the phone number.')

      const log = createMessageLog(supabaseAdmin)
      const message = {
        to: mother.phone, text, kind: 'staff_message' as const, motherId: mother.id,
        language: template.language, templateId: template.id, sentBy: caller.id,
      }
      if (mother.consent_status !== 'opted_in') {
        const reason = BLOCKED[mother.consent_status]
        await log.create({ ...message, provider: provider.name, status: 'blocked', reason })
        throw new HttpError(409, 'CONSENT_BLOCKED', reason)
      }
      const sent = await sendSms(message, provider, log)
      return json({ messageId: sent.messageId, status: sent.status, error: sent.error ?? null })
    })),
}
