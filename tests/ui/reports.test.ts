import { describe, expect, it } from 'vitest'
import type { Report } from '@/features/reports/api'
import { labelled, periodProblem, presetRange, reportCsv, timePoints } from '@/features/reports/report-data'
import { formatDateTime, formatRelativeDay, fromInputs, toDateInput, toTimeInput } from '@/lib/format'

const report: Report = {
  mothers_total: 12, mothers_registered: 3, appointments_by_status: { completed: 4, missed: 1 }, appointments_by_type: { ultrasound: 5 },
  outbound_by_status: { simulated: 6, blocked: 1 }, commands: { MENU: 2 }, message_languages: { sw: 6 }, consent_events: { opt_out: 1 },
  mothers_by_consent: { opted_in: 11 }, mothers_by_language: { en: 7 }, registrations_by_day: [{ day: '2027-01-04', count: 3 }],
  messages_by_day: [{ day: '2027-01-04', inbound: 2, outbound: 6 }],
} as Report

describe('the CSV file', () => {
  const csv = (facility: string) => reportCsv(report, { from: '2027-01-01', to: '2027-01-31', facility }).split('\r\n')
  it('contains the counts in plain words', () => {
    const lines = csv('Kisima Demo Health Centre')
    expect(lines[0]).toBe('Section,Item,Count')
    expect(lines).toContain('Report,Facility,Kisima Demo Health Centre')
    expect(lines).toContain('Outgoing messages by status,Blocked by consent,1')
    expect(lines).toContain('Consent changes,Opted out,1')
    expect(lines).toContain('Messages sent by day,4 Jan 2027,6')
  })
  it('cannot smuggle a formula into a spreadsheet, and quotes commas', () => {
    expect(csv('=HYPERLINK("http://evil.example")')).toContain(`Report,Facility,"'=HYPERLINK(""http://evil.example"")"`)
    expect(csv('Clinic, Town')).toContain('Report,Facility,"Clinic, Town"')
  })
})

describe('periods', () => {
  it('end today and have the chosen length', () => {
    expect(presetRange(7, '2027-01-07')).toEqual({ from: '2027-01-01', to: '2027-01-07' })
  })
  it.each([['', '2027-01-01', 'Choose the first and the last day.'], ['2027-01-02', '2027-01-01', 'The last day is before the first day.'], ['2025-01-01', '2027-01-01', 'Choose a period of up to one year.'], ['2027-01-01', '2027-01-01', null]])('%s to %s', (from, to, problem) => {
    expect(periodProblem(from, to)).toBe(problem)
  })
  it('longer than two months are added up by week', () => {
    const days = Array.from({ length: 90 }, (_, i) => ({ day: new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), count: 1 }))
    const { period, points } = timePoints(days, ({ count }) => [count])
    expect(period).toBe('Week')
    expect(points).toHaveLength(13)
    expect(points.reduce((sum, { values }) => sum + values[0]!, 0)).toBe(90)
    expect(timePoints(days.slice(0, 30), ({ count }) => [count]).period).toBe('Day')
  })
  it('use the wording of the rest of the dashboard', () => {
    expect(labelled({ opted_in: 3, new_code: 1 }, { opted_in: { label: 'Receives messages' } })).toEqual([{ label: 'Receives messages', value: 3 }, { label: 'new_code', value: 1 }])
  })
})

describe('dates on the screen', () => {
  it('are Kenyan, also around midnight', () => {
    expect(formatDateTime('2027-01-05T21:30:00Z')).toBe('6 Jan 2027, 12:30 AM')
    expect(toDateInput('2027-01-05T21:30:00Z')).toBe('2027-01-06')
    expect(toTimeInput('2027-01-05T21:30:00Z')).toBe('00:30')
    expect(fromInputs('2027-01-06', '09:00').toISOString()).toBe('2027-01-06T06:00:00.000Z')
  })
  it('near today are words', () => {
    expect(formatRelativeDay(new Date())).toBe('Today')
    expect(formatRelativeDay(new Date(Date.now() + 86_400_000))).toBe('Tomorrow')
  })
})
