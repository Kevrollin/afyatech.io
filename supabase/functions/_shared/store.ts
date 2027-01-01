import { check, type Db, unwrap, unwrapMaybe } from './db.ts'
import type { ContentCategory, Facility, Language, Settings, Template } from './domain.ts'
import type { ReminderStore } from './reminders.ts'
import type { ConversationStore } from './sms/engine.ts'

const FACILITY_COLUMNS = 'name, location, phone, opening_hours, opening_hours_sw, sms_note_en, sms_note_sw'
const SESSION_HOURS = 24

interface FacilityRow {
  name: string
  location: string | null
  phone: string | null
  opening_hours: string | null
  opening_hours_sw: string | null
  sms_note_en: string | null
  sms_note_sw: string | null
}

const toFacility = (row: FacilityRow): Facility => ({
  name: row.name, location: row.location, phone: row.phone,
  openingHours: row.opening_hours, openingHoursSw: row.opening_hours_sw,
  noteEn: row.sms_note_en, noteSw: row.sms_note_sw,
})

export async function loadSettings(admin: Db): Promise<Settings> {
  const row = unwrap(await admin.from('system_settings').select('demo_mode, default_language, timezone, max_send_attempts').single())
  return { demoMode: row.demo_mode, defaultLanguage: row.default_language, timezone: row.timezone, maxSendAttempts: row.max_send_attempts }
}

/** Which review states may be sent. Demonstration approval never reaches real phones. */
export function sendableReviewStates(settings: Settings, providerIsLive: boolean): ('approved' | 'demo_approved')[] {
  return settings.demoMode && !providerIsLive ? ['approved', 'demo_approved'] : ['approved']
}

async function approvedTemplates(
  admin: Db, categories: ContentCategory[], language: Language, states: ('approved' | 'demo_approved')[],
): Promise<Template[]> {
  return unwrap(await admin.from('message_templates').select('id, key, body')
    .in('category', categories).eq('language', language).eq('is_published', true).in('review_status', states)
    .order('sort_order').order('key'))
}

export function createConversationStore(
  admin: Db,
  context: { now: Date; inboundMessageId: string; reviewStates: ('approved' | 'demo_approved')[] },
): ConversationStore {
  return {
    async findMother(phone) {
      const row = unwrapMaybe(await admin.from('mothers')
        .select(`id, preferred_language, consent_status, facility:facilities!inner(${FACILITY_COLUMNS})`)
        .eq('phone', phone).eq('status', 'active').maybeSingle())
      return row && {
        id: row.id, language: row.preferred_language, consent: row.consent_status, facility: toFacility(row.facility),
      }
    },
    async getSession(phone) {
      const row = unwrapMaybe(await admin.from('sms_sessions').select('state, last_education_key')
        .eq('phone', phone).gt('expires_at', context.now.toISOString()).maybeSingle())
      return row && { awaitingReactivation: row.state === 'awaiting_reactivation', lastEducationKey: row.last_education_key }
    },
    async saveSession(phone, motherId, session) {
      check(await admin.from('sms_sessions').upsert({
        phone, mother_id: motherId,
        state: session.awaitingReactivation ? 'awaiting_reactivation' : 'idle',
        last_education_key: session.lastEducationKey,
        expires_at: new Date(context.now.getTime() + SESSION_HOURS * 3_600_000).toISOString(),
      }))
    },
    async recordConsent(motherId, type) {
      check(await admin.from('consent_events').insert({
        mother_id: motherId, event_type: type, channel: 'sms', message_id: context.inboundMessageId,
      }))
    },
    async nextVisit(motherId, after) {
      const row = unwrapMaybe(await admin.from('appointments')
        .select(`id, scheduled_at, facility:facilities!inner(${FACILITY_COLUMNS})`)
        .eq('mother_id', motherId).eq('status', 'scheduled').gt('scheduled_at', after.toISOString())
        .order('scheduled_at').limit(1).maybeSingle())
      return row && { id: row.id, at: new Date(row.scheduled_at), facility: toFacility(row.facility) }
    },
    approvedTemplates: (categories, language) => approvedTemplates(admin, categories, language, context.reviewStates),
  }
}

export function createReminderStore(admin: Db, reviewStates: ('approved' | 'demo_approved')[]): ReminderStore {
  return {
    async claim(limit, reminderId) {
      const rows = unwrap(await admin.rpc('claim_due_reminders', { p_limit: limit, p_reminder_id: reminderId }))
      return rows.map((row) => ({
        id: row.reminder_id, attempts: row.attempts,
        appointmentId: row.appointment_id, visitAt: new Date(row.appointment_time),
        visitStatus: row.appointment_status, visitUnchanged: row.visit_unchanged,
        motherId: row.mother_id, motherStatus: row.mother_status, phone: row.phone, language: row.preferred_language,
        facility: {
          name: row.facility_name, phone: row.facility_phone, location: row.facility_location,
          openingHours: null, openingHoursSw: null, noteEn: null, noteSw: null,
        },
      }))
    },
    async currentConsent(motherId) {
      return unwrap(await admin.from('mothers').select('consent_status').eq('id', motherId).single()).consent_status
    },
    templates: (language) => approvedTemplates(admin, ['appointment_reminder'], language, reviewStates),
    async finish(id, outcome) {
      unwrap(await admin.rpc('finish_reminder', {
        p_reminder_id: id, p_status: outcome.status, p_reason: outcome.reason,
        p_message_id: outcome.messageId, p_retry_at: outcome.retryAt?.toISOString(),
      }))
    },
  }
}
