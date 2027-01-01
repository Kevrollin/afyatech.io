import { wallClock } from '@shared/dates.ts'

/** The system works in Kenyan time, whatever the clock of the computer says. */
export const TIME_ZONE = 'Africa/Nairobi'
const OFFSET = '+03:00'

const formatter = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, ...options })
const dateShort = formatter({ day: 'numeric', month: 'short', year: 'numeric' })
const dayMonth = formatter({ day: 'numeric', month: 'short' })
const weekday = formatter({ weekday: 'short', day: 'numeric', month: 'short' })
const dateLong = formatter({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const time = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, hour: 'numeric', minute: '2-digit' })

type Moment = string | Date
const toDate = (value: Moment) => (typeof value === 'string' ? new Date(value.length === 10 ? `${value}T00:00:00${OFFSET}` : value) : value)

/** 6 Jan 2027 */
export const formatDate = (value: Moment) => dateShort.format(toDate(value))
/** 6 Jan */
export const formatDayMonth = (value: Moment) => dayMonth.format(toDate(value))
/** Wed 6 Jan */
export const formatWeekday = (value: Moment) => weekday.format(toDate(value))
/** Wednesday 6 January 2027 */
export const formatLongDate = (value: Moment) => dateLong.format(toDate(value))
/** 9:00 AM */
export const formatTime = (value: Moment) => time.format(toDate(value))
/** 6 Jan 2027, 9:00 AM */
export const formatDateTime = (value: Moment) => `${formatDate(value)}, ${formatTime(value)}`

/** The calendar date in Kenya as YYYY-MM-DD, as date fields need it. */
export function toDateInput(value: Moment = new Date()): string {
  const { year, month, day } = wallClock(toDate(value), TIME_ZONE)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
export function toTimeInput(value: Moment): string {
  const { hour, minute } = wallClock(toDate(value), TIME_ZONE)
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}
/** Turns a date field and a time field, read as Kenyan time, into a moment. */
export const fromInputs = (date: string, clock: string) => new Date(`${date}T${clock}:00${OFFSET}`)

const daysFromToday = (value: Moment) => Math.round((Date.parse(toDateInput(value)) - Date.parse(toDateInput())) / 86_400_000)
const NEAR: Record<number, string> = { 0: 'Today', 1: 'Tomorrow', [-1]: 'Yesterday' }

/** Today, Tomorrow, Yesterday or the date. The year is added when it is not obvious. */
export function formatRelativeDay(value: Moment): string {
  const days = daysFromToday(value)
  return NEAR[days] ?? (Math.abs(days) > 180 ? formatDate(value) : formatWeekday(value))
}
/** The same in the middle of a sentence: "planned for tomorrow". */
export const relativeDayInSentence = (value: Moment) => (daysFromToday(value) in NEAR ? formatRelativeDay(value).toLowerCase() : formatRelativeDay(value))
/** Whether formatRelativeDay gives a word instead of a date. */
export const isNearToday = (value: Moment) => daysFromToday(value) in NEAR

/** For lists of recent things: "5 min ago", then the time, then the date. */
export function formatWhen(value: Moment): string {
  const minutes = Math.round((Date.now() - toDate(value).getTime()) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  const day = formatRelativeDay(value)
  return day === 'Today' ? `Today, ${formatTime(value)}` : day === 'Yesterday' ? `Yesterday, ${formatTime(value)}` : formatDateTime(value)
}

const number = new Intl.NumberFormat('en-GB')
export const formatNumber = (value: number) => number.format(value)
export const plural = (count: number, one: string, many = `${one}s`) => `${formatNumber(count)} ${count === 1 ? one : many}`
