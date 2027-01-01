import { withSupabase } from '@supabase/server'
import { z } from 'zod'
import type { Database } from '../_shared/database.types.ts'
import { unwrapMaybe } from '../_shared/db.ts'
import { HttpError, json, readBody, requireStaff, respond } from '../_shared/http.ts'
import { receiveSms } from '../_shared/inbound.ts'
import { normaliseKenyanMobile } from '../_shared/phone.ts'
import { simulatorProvider } from '../_shared/providers/simulator.ts'
import { loadSettings } from '../_shared/store.ts'

const Body = z.object({ phone: z.string().max(30), text: z.string().trim().min(1, 'Write a message first.').max(480) })

/** Plays the part of a mother's phone. The message goes through the same processing as a real one. */
export default {
  fetch: withSupabase<Database>({ auth: 'user' }, (request, { supabase, supabaseAdmin, userClaims }) =>
    respond(async () => {
      const body = await readBody(request, Body)
      const caller = await requireStaff(supabase, userClaims?.id, ['admin', 'health_worker'])

      const settings = await loadSettings(supabaseAdmin)
      if (!settings.demoMode) throw new HttpError(403, 'DEMO_OFF', 'The simulator is only available in demonstration mode.')

      const phone = normaliseKenyanMobile(body.phone)
      if (!phone) throw new HttpError(400, 'INVALID_PHONE', 'Enter a Kenyan mobile number, for example 0712 345 678.')

      // A health worker may only act for mothers that they can see.
      const mother = unwrapMaybe(await supabaseAdmin.from('mothers').select('id').eq('phone', phone).eq('status', 'active').maybeSingle())
      if (mother) {
        const visible = unwrapMaybe(await supabase.from('mothers').select('id').eq('id', mother.id).maybeSingle())
        if (!visible) throw new HttpError(403, 'NO_ACCESS', 'This number cannot be used from your account.')
      }

      return json(await receiveSms(supabaseAdmin, simulatorProvider, settings, {
        from: phone, text: body.text, providerMessageId: `sim-${crypto.randomUUID()}`, sentBy: caller.id,
      }))
    })),
}
