import type { Enums } from '@/lib/supabase'
import { formatTime, relativeDayInSentence } from '@/lib/format'
import type { Reminder } from './api'

const NO_CONSENT: Record<Exclude<Enums['consent_status'], 'opted_in'>, string> = {
  not_recorded: 'None until she agrees to messages',
  declined: 'None, she declined messages',
  opted_out: 'None, she opted out',
}

/** One line about the reminder of an appointment. Reads well under the heading or after the word "Reminder". */
export function ReminderNote({ appointment, consent }: {
  appointment: { scheduled_at: string; status: Enums['appointment_status']; reminders: Reminder[] }
  consent: Enums['consent_status']
}) {
  // Reminders for an earlier date of a moved appointment are history.
  const current = appointment.reminders
    .filter((reminder) => reminder.appointment_time === appointment.scheduled_at && reminder.status !== 'cancelled')
    .sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for))
  const planned = current.find((reminder) => reminder.status === 'pending')
  const handled = current.filter((reminder) => reminder.status !== 'pending').at(-1)

  if (planned && consent !== 'opted_in') return <span className="text-warn">{NO_CONSENT[consent]}</span>
  if (planned) return <>Planned for {relativeDayInSentence(planned.scheduled_for)}, {formatTime(planned.scheduled_for)}</>
  if (handled) {
    switch (handled.status) {
      case 'simulated': return <>Simulated {relativeDayInSentence(handled.scheduled_for)}</>
      case 'sent': return <>Accepted by provider</>
      case 'processing': return <>Being sent</>
      default: return <span className="text-warn">{handled.outcome_reason ?? 'Not sent'}</span>
    }
  }
  return <span className="text-muted">{appointment.status === 'scheduled' && new Date(appointment.scheduled_at) > new Date() ? 'None, booked too close to the time' : 'None'}</span>
}
