import { daysBetween, gestation } from '@shared/dates.ts'
import { plural, toDateInput } from '@/lib/format'

/** "24 weeks and 3 days", or what is known when the dates do not allow a figure. */
export function gestationText(dueDate: string, today = toDateInput()): string {
  const age = gestation(dueDate, today)
  if (!age) return 'Cannot be worked out from this date'
  return age.days ? `${plural(age.weeks, 'week')} and ${plural(age.days, 'day')}` : plural(age.weeks, 'week')
}

export function dueInText(dueDate: string, today = toDateInput()): string {
  const days = daysBetween(today, dueDate)
  if (days === 0) return 'today'
  const amount = Math.abs(days) < 14 ? plural(Math.abs(days), 'day') : plural(Math.round(Math.abs(days) / 7), 'week')
  return days > 0 ? `in ${amount}` : `${amount} ago`
}
