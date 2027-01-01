import type { Language } from './domain.ts'

const WEEKDAYS: Record<Language, string[]> = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  sw: ['Jumapili', 'Jumatatu', 'Jumanne', 'Jumatano', 'Alhamisi', 'Ijumaa', 'Jumamosi'],
}
const MONTHS: Record<Language, string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  sw: ['Januari', 'Februari', 'Machi', 'Aprili', 'Mei', 'Juni', 'Julai', 'Agosti', 'Septemba', 'Oktoba', 'Novemba', 'Desemba'],
}

/** The date and time on the wall clock in a time zone, wherever this code runs. */
export function wallClock(moment: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
    }).formatToParts(moment).map((part) => [part.type, Number(part.value)]),
  ) as Record<'year' | 'month' | 'day' | 'hour' | 'minute', number>
  return { ...parts, weekday: new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay() }
}

/** "Wednesday 6 January 2027" or "Jumatano 6 Januari 2027". */
export function visitDate(moment: Date, language: Language, timeZone: string): string {
  const { weekday, day, month, year } = wallClock(moment, timeZone)
  return `${WEEKDAYS[language][weekday]} ${day} ${MONTHS[language][month - 1]} ${year}`
}

/**
 * "9:00 AM", or in Kiswahili "saa 3:00 asubuhi (9:00 AM)".
 * Kiswahili counts the hours from sunrise, so 9:00 is the third hour. Both forms are given,
 * because a visit time must not be open to two readings.
 */
export function visitTime(moment: Date, language: Language, timeZone: string): string {
  const { hour, minute } = wallClock(moment, timeZone)
  const minutes = String(minute).padStart(2, '0')
  const clock = `${hour % 12 || 12}:${minutes} ${hour < 12 ? 'AM' : 'PM'}`
  if (language === 'en') return clock
  const period = hour < 5 ? 'usiku' : hour < 6 ? 'alfajiri' : hour < 12 ? 'asubuhi' : hour < 16 ? 'mchana' : hour < 19 ? 'jioni' : 'usiku'
  return `saa ${(hour + 6) % 12 || 12}:${minutes} ${period} (${clock})`
}

const DAY_MS = 86_400_000
const FULL_TERM_DAYS = 280

/** Days between two calendar dates written as YYYY-MM-DD. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

/** Estimated due date from the first day of the last menstrual period (280 days). */
export function dueDateFromLmp(lmpDate: string): string {
  return addDays(lmpDate, FULL_TERM_DAYS)
}

/**
 * Completed weeks and days of pregnancy, counted back from the estimated due date.
 * An arithmetic estimate for planning visits. It is not a clinical assessment.
 */
export function gestation(dueDate: string, today: string): { weeks: number; days: number } | null {
  const total = FULL_TERM_DAYS - daysBetween(today, dueDate)
  if (total < 0 || total > FULL_TERM_DAYS + 28) return null
  return { weeks: Math.floor(total / 7), days: total % 7 }
}
