import { addDays, daysBetween } from '@shared/dates.ts'
import type { TimePoint } from '@/components/charts/time-chart'
import { formatDate, formatDayMonth, formatWeekday } from '@/lib/format'
import * as labels from '@/lib/labels'
import type { Report } from './api'

/** More days than this are shown by week, because single days would be too thin to read. */
const DAYS_LIMIT = 62

/** Turns daily counts into the points of a chart, by day or by week. */
export function timePoints<T extends { day: string }>(days: T[], values: (day: T) => number[]): { period: 'Day' | 'Week'; points: TimePoint[] } {
  if (days.length <= DAYS_LIMIT) {
    return { period: 'Day', points: days.map((day) => ({ label: formatDayMonth(day.day), title: formatWeekday(day.day), values: values(day) })) }
  }
  const points: TimePoint[] = []
  for (let start = 0; start < days.length; start += 7) {
    const week = days.slice(start, start + 7)
    const [first, last] = [week[0]!.day, week.at(-1)!.day]
    points.push({
      label: formatDayMonth(first), title: `${formatDayMonth(first)} to ${formatDayMonth(last)}`,
      values: week.map(values).reduce((sum, day) => sum.map((value, i) => value + day[i]!)),
    })
  }
  return { period: 'Week', points }
}

type Labels = Record<string, string | { label: string }>

/** Counts by code, for example {opt_in: 3}, with the wording used everywhere else. */
export const labelled = (counts: Partial<Record<string, number>>, names: Labels) =>
  Object.entries(counts).map(([code, value]) => {
    const name = names[code] ?? code
    return { label: typeof name === 'string' ? name : name.label, value: value ?? 0 }
  })

export const sum = (counts: Partial<Record<string, number>>) => Object.values(counts).reduce<number>((total, value) => total + (value ?? 0), 0)

export function periodProblem(from: string, to: string): string | null {
  if (!from || !to) return 'Choose the first and the last day.'
  if (to < from) return 'The last day is before the first day.'
  if (daysBetween(from, to) > 366) return 'Choose a period of up to one year.'
  return null
}

export const presetRange = (days: number, today: string) => ({ from: addDays(today, 1 - days), to: today })

/** A spreadsheet program must not read a text as a formula. */
const cell = (value: string | number) => {
  const text = typeof value === 'string' && /^[=+\-@\t]/.test(value) ? `'${value}` : String(value)
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** The figures of the report as CSV. Counts only: no names, no phone numbers, no message texts. */
export function reportCsv(report: Report, scope: { from: string; to: string; facility: string }): string {
  const rows: (string | number)[][] = [
    ['Section', 'Item', 'Count'],
    ['Report', 'Facility', scope.facility], ['Report', 'First day', scope.from], ['Report', 'Last day', scope.to],
    ['Mothers', 'Registered by the last day', report.mothers_total], ['Mothers', 'Registered in the period', report.mothers_registered],
  ]
  const add = (section: string, counts: Partial<Record<string, number>>, names: Labels) => {
    for (const { label, value } of labelled(counts, names)) rows.push([section, label, value])
  }
  add('Appointments by status', report.appointments_by_status, labels.appointmentStatus)
  add('Appointments by type', report.appointments_by_type, labels.appointmentType)
  add('Outgoing messages by status', report.outbound_by_status, labels.messageStatus)
  add('What mothers asked for', report.commands, labels.command)
  add('Language of outgoing messages', report.message_languages, labels.language)
  add('Consent changes', report.consent_events, labels.consentEvent)
  add('Active mothers by consent today', report.mothers_by_consent, labels.consentStatus)
  add('Active mothers by language today', report.mothers_by_language, labels.language)
  for (const { day, count } of report.registrations_by_day) rows.push(['Registrations by day', formatDate(day), count])
  for (const { day, inbound, outbound } of report.messages_by_day) {
    rows.push(['Messages received by day', formatDate(day), inbound], ['Messages sent by day', formatDate(day), outbound])
  }
  return rows.map((row) => row.map(cell).join(',')).join('\r\n')
}

export function download(name: string, content: string) {
  // The mark at the beginning tells Excel that the file is UTF-8.
  const url = URL.createObjectURL(new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  link.click()
  URL.revokeObjectURL(url)
}
