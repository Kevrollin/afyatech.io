import { visitDate, visitTime } from './dates.ts'
import type { AppointmentStatus, ConsentStatus, Facility, Language, RecordStatus, Settings, Template } from './domain.ts'
import { type MessageLog, sendSms } from './outbound.ts'
import type { SmsProvider } from './providers/types.ts'
import { facilityValues, renderTemplate, visitValues } from './sms/templates.ts'
import { systemTexts } from './sms/texts.ts'

export interface DueReminder {
  id: string
  /** Including the attempt that is about to be made. */
  attempts: number
  appointmentId: string
  visitAt: Date
  visitStatus: AppointmentStatus
  visitUnchanged: boolean
  motherId: string
  motherStatus: RecordStatus
  phone: string
  language: Language
  facility: Facility
}

export interface Outcome {
  status: 'sent' | 'simulated' | 'failed' | 'skipped'
  reason?: string
  messageId?: string
  /** Set to try again later instead of closing the reminder. */
  retryAt?: Date
}

export interface ReminderStore {
  /** Hands out due reminders. The same reminder is never handed out twice at the same time. */
  claim(limit: number, reminderId?: string): Promise<DueReminder[]>
  currentConsent(motherId: string): Promise<ConsentStatus>
  templates(language: Language): Promise<Template[]>
  finish(id: string, outcome: Outcome): Promise<void>
}

export interface RunSummary {
  claimed: number
  sent: number
  simulated: number
  skipped: number
  failed: number
  retried: number
}

const PARALLEL = 5
const RETRY_MINUTES = [5, 15, 45, 90]
const MINUTE = 60_000

const NO_CONSENT: Record<Exclude<ConsentStatus, 'opted_in'>, string> = {
  opted_out: 'Not sent: the mother has opted out.',
  declined: 'Not sent: the mother declined messages.',
  not_recorded: 'Not sent: no consent is recorded.',
}

/** Why a reminder must not go out, or null when it may. */
export function skipReason(reminder: DueReminder, consent: ConsentStatus, now: Date): string | null {
  if (reminder.visitStatus !== 'scheduled') return 'Not sent: the appointment is no longer scheduled.'
  if (!reminder.visitUnchanged) return 'Not sent: the appointment was moved.'
  if (reminder.visitAt <= now) return 'Not sent: the time of the appointment has passed.'
  if (reminder.motherStatus !== 'active') return 'Not sent: the record is inactive.'
  return consent === 'opted_in' ? null : NO_CONSENT[consent]
}

/** When to try again after a temporary failure. Null when the limit is reached or the visit is too close. */
export function nextAttempt(attempts: number, maxAttempts: number, visitAt: Date, now: Date): Date | null {
  if (attempts >= maxAttempts) return null
  const at = new Date(now.getTime() + RETRY_MINUTES[Math.min(attempts, RETRY_MINUTES.length) - 1]! * MINUTE)
  return at.getTime() <= visitAt.getTime() - 60 * MINUTE ? at : null
}

export function reminderText(reminder: DueReminder, templates: Template[], timeZone: string): { text: string; templateId?: string } {
  const { language, facility, visitAt } = reminder
  const values = { ...facilityValues(facility, language), ...visitValues(visitAt, language, timeZone) }
  for (const template of templates) {
    const text = renderTemplate(template.body, values)
    if (text) return { text, templateId: template.id }
  }
  return {
    text: systemTexts[language].reminder({
      date: visitDate(visitAt, language, timeZone), time: visitTime(visitAt, language, timeZone), facility: facility.name,
    }),
  }
}

export async function processReminders(deps: {
  store: ReminderStore
  provider: SmsProvider
  log: MessageLog
  settings: Settings
  clock?: () => Date
}, options: { limit?: number; reminderId?: string; sentBy?: string } = {}): Promise<RunSummary> {
  const { store, provider, log, settings, clock = () => new Date() } = deps
  const summary: RunSummary = { claimed: 0, sent: 0, simulated: 0, skipped: 0, failed: 0, retried: 0 }

  async function handle(reminder: DueReminder): Promise<Outcome> {
    // Asked again right before sending. Consent may have changed since the reminder was claimed.
    const consent = await store.currentConsent(reminder.motherId)
    const { text, templateId } = reminderText(reminder, await store.templates(reminder.language), settings.timezone)
    const message = {
      to: reminder.phone, text, kind: 'reminder' as const, motherId: reminder.motherId, language: reminder.language,
      templateId, appointmentId: reminder.appointmentId, sentBy: options.sentBy,
    }

    const reason = skipReason(reminder, consent, clock())
    if (reason) {
      // A message stopped by consent is shown in the SMS Centre. Other reasons only concern the visit.
      const blocked = consent !== 'opted_in'
      const messageId = blocked ? await log.create({ ...message, provider: provider.name, status: 'blocked', reason }) : undefined
      return { status: 'skipped', reason, messageId }
    }

    const sent = await sendSms(message, provider, log)
    if (sent.status === 'simulated') return { status: 'simulated', reason: 'Handled by the simulator. No SMS left the system.', messageId: sent.messageId }
    if (sent.status !== 'failed' && sent.status !== 'unknown') return { status: 'sent', reason: 'Accepted by the SMS provider.', messageId: sent.messageId }

    const retryAt = sent.retryable ? nextAttempt(reminder.attempts, settings.maxSendAttempts, reminder.visitAt, clock()) : null
    return { status: 'failed', reason: sent.error ?? 'The SMS provider did not accept the message.', messageId: sent.messageId, retryAt: retryAt ?? undefined }
  }

  const due = await store.claim(options.limit ?? 50, options.reminderId)
  summary.claimed = due.length
  for (let i = 0; i < due.length; i += PARALLEL) {
    await Promise.all(due.slice(i, i + PARALLEL).map(async (reminder) => {
      let outcome: Outcome
      try {
        outcome = await handle(reminder)
      } catch (error) {
        // The message may already be out, so this reminder is closed and not repeated.
        console.error('Reminder failed', reminder.id, error)
        outcome = { status: 'failed', reason: 'Internal error while sending. Not repeated, to avoid a duplicate.' }
      }
      await store.finish(reminder.id, outcome)
      summary[outcome.retryAt ? 'retried' : outcome.status]++
    }))
  }
  return summary
}
