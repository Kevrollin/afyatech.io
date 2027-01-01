import { describe, expect, it } from 'vitest'
import { axisTicks, labelledPoints, separateLabels } from '@/components/charts/scale'
import { copyText, randomText } from '@/lib/browser'
import { dueDateFromLmp, gestation, visitDate, visitTime } from '@shared/dates.ts'
import { formatPhone, maskPhone, normaliseKenyanMobile, normaliseKenyanPhone, normaliseSender } from '@shared/phone.ts'
import { invalidTokens, renderTemplate } from '@shared/sms/templates.ts'
import { toSmsText } from '@shared/sms/encoding.ts'

describe('a plain http address', () => {
  it('has no clipboard, which the page can explain', () => expect(copyText('text')).rejects.toThrow(TypeError))

  it('still gets names that differ and fit into an address', () => {
    const names = Array.from({ length: 200 }, () => randomText(12))
    expect(new Set(names).size).toBe(200)
    for (const name of names) expect(name).toMatch(/^[a-z0-9]{12}$/)
  })
})

describe('phone numbers', () => {
  it.each(['0712345678', '712345678', '254712345678', '+254712345678', '+254 712 345 678', '0712-345-678', '00254712345678', '(0712) 345678'])(
    'normalises %s', (input) => expect(normaliseKenyanMobile(input)).toBe('+254712345678'))

  it('accepts the newer 01 range', () => expect(normaliseKenyanMobile('0110 123 456')).toBe('+254110123456'))

  it.each(['', '071234567', '07123456789', '0812345678', '+255712345678', '+44 7700 900123', 'abc', '0712345abc', '0202712345'])(
    'refuses %j', (input) => expect(normaliseKenyanMobile(input)).toBeNull())

  it('accepts a landline for a facility only', () => {
    expect(normaliseKenyanPhone('020 271 2345')).toBe('+254202712345')
    expect(normaliseKenyanPhone('0712345678')).toBe('+254712345678')
    expect(normaliseKenyanPhone('123')).toBeNull()
  })

  it('shows, masks and keeps unknown senders', () => {
    expect(formatPhone('+254712345678')).toBe('0712 345 678')
    expect(maskPhone('+254712345678')).toBe('+2547***678')
    expect(normaliseSender('0712345678')).toBe('+254712345678')
    expect(normaliseSender('+255712345678')).toBe('+255712345678')
  })
})

describe('dates and times', () => {
  const at = (time: string) => new Date(`2027-01-06T${time}:00+03:00`)

  it('does not depend on the time zone of the server', () => {
    expect(visitDate(new Date('2027-01-05T22:30:00Z'), 'en', 'Africa/Nairobi')).toBe('Wednesday 6 January 2027')
  })

  it.each([
    ['05:30', 'saa 11:30 alfajiri (5:30 AM)'], ['07:00', 'saa 1:00 asubuhi (7:00 AM)'], ['09:00', 'saa 3:00 asubuhi (9:00 AM)'],
    ['12:00', 'saa 6:00 mchana (12:00 PM)'], ['16:15', 'saa 10:15 jioni (4:15 PM)'], ['18:00', 'saa 12:00 jioni (6:00 PM)'],
    ['19:00', 'saa 1:00 usiku (7:00 PM)'], ['00:00', 'saa 6:00 usiku (12:00 AM)'],
  ])('says %s in Kiswahili as %s', (time, expected) => {
    expect(visitTime(at(time), 'sw', 'Africa/Nairobi')).toBe(expected)
  })

  it('works out the due date and the weeks of pregnancy', () => {
    expect(dueDateFromLmp('2026-10-01')).toBe('2027-07-08')
    expect(gestation('2027-07-08', '2026-10-01')).toEqual({ weeks: 0, days: 0 })
    expect(gestation('2027-07-08', '2026-12-31')).toEqual({ weeks: 13, days: 0 })
    expect(gestation('2027-07-08', '2027-07-10')).toEqual({ weeks: 40, days: 2 })
    expect(gestation('2027-07-08', '2026-09-30')).toBeNull()
    expect(gestation('2027-07-08', '2027-09-01')).toBeNull()
  })
})

describe('templates', () => {
  it('fills in values, or gives nothing when one is missing', () => {
    expect(renderTemplate('Call {facility_name}.', { facility_name: 'Kisima' })).toBe('Call Kisima.')
    expect(renderTemplate('Call {facility_phone}.', { facility_phone: null })).toBeNull()
    expect(renderTemplate('Dear {mother_name}', {})).toBeNull()
  })

  it('finds tokens that would not be filled in', () => {
    expect(invalidTokens('{facility_name} {name} {appointment_date}', 'pregnancy_education')).toEqual(['name', 'appointment_date'])
    expect(invalidTokens('{facility_name} {appointment_date}', 'appointment_reminder')).toEqual([])
  })

  it('replaces typographic characters', () => {
    expect(toSmsText('“Don’t wait” – go…\r\nNow ')).toBe('"Don\'t wait" - go...\nNow')
  })
})

describe('charts', () => {
  it('have whole-number steps, at most four', () => {
    expect(axisTicks(0)).toEqual([0, 1])
    expect(axisTicks(7)).toEqual([0, 2, 4, 6, 8])
    expect(axisTicks(35)).toEqual([0, 10, 20, 30, 40])
  })
  it('always name the latest day', () => {
    expect([...labelledPoints(30, 600, 62)].sort((a, b) => a - b).at(-1)).toBe(29)
    expect(labelledPoints(5, 600, 62).size).toBe(5)
  })
  it('keep the names at the ends of the lines apart, and above the axis', () => {
    expect(separateLabels([50, 120], 18, 200)).toEqual([50, 120])
    expect(separateLabels([100, 104], 18, 200)).toEqual([93, 111])
    expect(separateLabels([200, 200], 18, 200)).toEqual([182, 200])
    expect(separateLabels([198, 170], 18, 200)).toEqual([198, 170])
  })
})
