import { formatDateTime } from '@/lib/format'
import * as labels from '@/lib/labels'
import type { Enums } from '@/lib/supabase'
import type { Activity } from './api'

type Change = { from: unknown; to: unknown }

export const ENTITIES: Record<string, string> = {
  mothers: 'Mothers', pregnancies: 'Pregnancies', appointments: 'Appointments', consent_events: 'Consent', message_templates: 'Health content',
  facilities: 'Facilities', profiles: 'Staff accounts', system_settings: 'Settings',
}

const FIELDS: Record<string, string> = {
  full_name: 'name', phone: 'phone number', preferred_language: 'language', facility_id: 'facility', status: 'status', due_date: 'due date', lmp_date: 'due date',
  due_date_basis: 'due date', ended_on: 'end date', notes: 'notes', type: 'type', pregnancy_id: 'pregnancy', title: 'title', body: 'text', category: 'category',
  sort_order: 'order', review_note: 'review note', county: 'county', location: 'location', opening_hours: 'opening hours', opening_hours_sw: 'opening hours',
  sms_note_en: 'extra SMS line', sms_note_sw: 'extra SMS line', role: 'role', demo_mode: 'demonstration mode', default_language: 'default language',
  reminders_enabled: 'automatic reminders', reminder_lead_hours: 'reminder time', second_reminder_lead_hours: 'second reminder', send_window_start: 'sending hours',
  send_window_end: 'sending hours', max_send_attempts: 'number of attempts', message_retention_days: 'storage time of messages', must_change_password: 'password',
}

/** What happened, in words that need no knowledge of the database: "moved an appointment to 6 Jan". */
export function activityText({ action, entity, changed_fields, details }: Activity): string {
  const values = (details ?? {}) as Record<string, unknown>
  const changed = changed_fields ?? []
  const to = (field: string) => (changed.includes(field) ? (values[field] as Change | undefined)?.to : undefined)
  const others = [...new Set(changed.map((field) => FIELDS[field]).filter(Boolean))].join(', ')

  if (action === 'created') {
    switch (entity) {
      case 'mothers': return 'Registered a mother'
      case 'pregnancies': return 'Recorded a pregnancy'
      case 'appointments': return typeof values.scheduled_at === 'string' ? `Booked an appointment for ${formatDateTime(values.scheduled_at)}` : 'Booked an appointment'
      case 'consent_events': return `Consent: ${(labels.consentEvent[values.event_type as Enums['consent_event_type']] ?? 'recorded').toLowerCase().replace('yes', 'YES')}`
      case 'message_templates': return `Drafted health content in ${labels.language[values.language as Enums['language_code']] ?? 'one language'}`
      case 'facilities': return 'Added a facility'
      case 'profiles': return `Created an account: ${(labels.role[values.role as Enums['app_role']] ?? 'staff').toLowerCase()}`
      default: return 'Added an entry'
    }
  }
  switch (entity) {
    case 'mothers':
      if (to('status') === 'inactive') return 'Marked a record as inactive'
      if (to('status') === 'active') return 'Marked a record as active'
      if (changed.includes('facility_id')) return 'Moved a record to another facility'
      return `Changed a record: ${others}`
    case 'pregnancies':
      return to('status') === 'active' ? 'Reopened a pregnancy' : to('status') ? 'Closed a pregnancy' : 'Corrected the dates of a pregnancy'
    case 'appointments': {
      const status = to('status')
      if (status === 'scheduled') return 'Reopened an appointment'
      if (status) return `Marked an appointment as ${labels.appointmentStatus[status as Enums['appointment_status']].label.toLowerCase()}`
      const moved = to('scheduled_at')
      return typeof moved === 'string' ? `Moved an appointment to ${formatDateTime(moved)}` : `Changed an appointment: ${others}`
    }
    case 'message_templates': {
      if (to('is_published') === true) return 'Published health content'
      const review = to('review_status')
      if (review === 'approved') return 'Approved health content'
      if (review === 'demo_approved') return 'Allowed health content for demonstration'
      if (review === 'changes_requested') return 'Requested changes to health content'
      if (review === 'pending_review') return 'Submitted health content for review'
      if (to('is_published') === false && !changed.includes('body')) return 'Took health content offline'
      return 'Edited health content'
    }
    case 'profiles':
      if (to('status') === 'suspended') return 'Suspended an account'
      if (to('status') === 'active') return 'Reactivated an account'
      return `Changed an account: ${others}`
    case 'facilities': return `Changed a facility: ${others}`
    case 'system_settings': return `Changed the settings: ${others}`
    default: return 'Changed an entry'
  }
}
