import type { Enums } from './supabase'

export type Tone = 'neutral' | 'info' | 'good' | 'warn' | 'bad'
type Labelled<T extends string> = Record<T, { label: string; tone: Tone }>

/** Wording and colour of every status, in one place. */
export const consentStatus: Labelled<Enums['consent_status']> = {
  opted_in: { label: 'Receives messages', tone: 'good' },
  not_recorded: { label: 'Not asked yet', tone: 'warn' },
  declined: { label: 'Declined', tone: 'neutral' },
  opted_out: { label: 'Opted out', tone: 'bad' },
}
export const consentEvent: Record<Enums['consent_event_type'], string> = {
  opt_in: 'Agreed to messages',
  decline: 'Declined messages',
  opt_out: 'Opted out',
  reactivation_requested: 'Asked to start again, waiting for YES',
  reactivation_confirmed: 'Confirmed, messages are active again',
}
export const recordStatus: Labelled<Enums['record_status']> = {
  active: { label: 'Active', tone: 'good' },
  inactive: { label: 'Inactive', tone: 'neutral' },
}
export const appointmentStatus: Labelled<Enums['appointment_status']> = {
  scheduled: { label: 'Scheduled', tone: 'info' },
  completed: { label: 'Completed', tone: 'good' },
  missed: { label: 'Missed', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}
export const appointmentType: Record<Enums['appointment_type'], string> = {
  antenatal_visit: 'Antenatal visit',
  ultrasound: 'Ultrasound',
  laboratory: 'Laboratory',
  vaccination: 'Vaccination',
  postnatal_visit: 'Postnatal visit',
  other: 'Other',
}
export const pregnancyStatus: Labelled<Enums['pregnancy_status']> = {
  active: { label: 'Active', tone: 'info' },
  completed: { label: 'Completed', tone: 'good' },
  ended: { label: 'Ended', tone: 'neutral' },
}
export const dueDateBasis: Record<Enums['due_date_basis'], string> = {
  lmp: 'Last menstrual period',
  ultrasound: 'Ultrasound',
  facility_record: 'Facility record',
}
export const messageStatus: Labelled<Enums['message_status']> & Record<Enums['message_status'], { explanation: string }> = {
  received: { label: 'Received', tone: 'neutral', explanation: 'Sent by the mother and received by the system.' },
  queued: { label: 'Queued', tone: 'neutral', explanation: 'Waiting to be handed to the SMS provider, or waiting at the provider.' },
  submitted: { label: 'Accepted by provider', tone: 'info', explanation: 'The SMS provider accepted the message. This does not mean that it has arrived.' },
  sent: { label: 'Sent to network', tone: 'info', explanation: 'The provider passed the message to the mobile network. It has not been confirmed on the phone.' },
  delivered: { label: 'Delivered', tone: 'good', explanation: 'The provider reported that the message arrived on the phone.' },
  failed: { label: 'Failed', tone: 'bad', explanation: 'The message was not sent or could not be delivered.' },
  unknown: { label: 'Outcome unknown', tone: 'warn', explanation: 'The provider gave no clear answer. The message may or may not have been sent, so it is not repeated automatically.' },
  simulated: { label: 'Simulated', tone: 'neutral', explanation: 'Handled by the built-in simulator. No SMS left the system.' },
  blocked: { label: 'Blocked by consent', tone: 'warn', explanation: 'Not sent, because the mother has not agreed to messages or has opted out.' },
}
export const messageKind: Record<Enums['message_kind'], string> = {
  command: 'From the mother',
  reply: 'Automatic reply',
  reminder: 'Appointment reminder',
  staff_message: 'Sent by staff',
}
export const command: Record<string, string> = {
  MENU: 'Menu', HELP: 'Help', APPOINTMENT: 'Next appointment', EDUCATION: 'Pregnancy education', WARNING_SIGNS: 'Warning signs',
  FACILITY: 'Facility information', STOP: 'Stop messages', START: 'Start messages', YES: 'Confirm', UNKNOWN: 'Not understood',
}
export const reminderStatus: Labelled<Enums['reminder_status']> = {
  pending: { label: 'Planned', tone: 'info' },
  processing: { label: 'Sending', tone: 'info' },
  sent: { label: 'Accepted by provider', tone: 'good' },
  simulated: { label: 'Simulated', tone: 'neutral' },
  failed: { label: 'Failed', tone: 'bad' },
  skipped: { label: 'Not sent', tone: 'warn' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}
export const contentCategory: Record<Enums['content_category'], string> = {
  antenatal_care: 'Antenatal care',
  pregnancy_education: 'Pregnancy education',
  maternal_wellbeing: 'General maternal wellbeing',
  warning_signs: 'Warning signs',
  referral_information: 'Referral information',
  facility_information: 'Facility information',
  appointment_reminder: 'Appointment reminder',
}
export const reviewStatus: Labelled<Enums['review_status']> = {
  draft: { label: 'Draft', tone: 'neutral' },
  pending_review: { label: 'Waiting for review', tone: 'warn' },
  changes_requested: { label: 'Changes requested', tone: 'bad' },
  demo_approved: { label: 'Demonstration only', tone: 'warn' },
  approved: { label: 'Approved', tone: 'good' },
}
export const language: Record<Enums['language_code'], string> = { en: 'English', sw: 'Kiswahili' }
export const role: Record<Enums['app_role'], string> = {
  admin: 'Administrator',
  health_worker: 'Health worker',
  content_reviewer: 'Content reviewer',
}
export const provider: Record<Enums['sms_provider'], string> = { simulator: 'Simulator', africastalking: "Africa's Talking" }

/** Options for a select field, in the order in which they are written above. */
export const options = <T extends string>(labels: Record<T, string | { label: string }>) =>
  (Object.entries(labels) as [T, string | { label: string }][]).map(([value, text]) => ({ value, label: typeof text === 'string' ? text : text.label }))
