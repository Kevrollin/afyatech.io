import { visitDate, visitTime } from '../dates.ts'
import type { ContentCategory, Facility, Language } from '../domain.ts'
import { formatPhone } from '../phone.ts'
import { toSmsText } from './encoding.ts'

/** What may appear in a template between curly brackets. There is no token for the mother's name. */
export const FACILITY_TOKENS = ['facility_name', 'facility_phone', 'facility_location', 'facility_hours'] as const
export type Token = (typeof FACILITY_TOKENS)[number] | 'appointment_date' | 'appointment_time'
export type TokenValues = Partial<Record<Token, string | null>>

export function allowedTokens(category: ContentCategory): readonly Token[] {
  return category === 'appointment_reminder' ? ['appointment_date', 'appointment_time', 'facility_name', 'facility_phone', 'facility_location'] : FACILITY_TOKENS
}

/** Tokens in a text that would not be filled in, including misspelled ones. */
export function invalidTokens(body: string, category: ContentCategory): string[] {
  const allowed: readonly string[] = allowedTokens(category)
  return [...body.matchAll(/\{([^}]*)\}/g)].map((match) => match[1]!).filter((token) => !allowed.includes(token))
}

/** Fills in a template. Gives null when a value is missing, so that no message goes out with a gap. */
export function renderTemplate(body: string, values: TokenValues): string | null {
  let complete = true
  const text = body.replace(/\{([^}]*)\}/g, (_, token: string) => {
    const value = values[token as Token]
    if (!value) complete = false
    return value ?? ''
  })
  return complete ? toSmsText(text) : null
}

export function facilityValues(facility: Facility, language: Language): TokenValues {
  return {
    facility_name: facility.name,
    facility_phone: facility.phone ? formatPhone(facility.phone) : null,
    facility_location: facility.location,
    facility_hours: language === 'sw' ? (facility.openingHoursSw ?? facility.openingHours) : facility.openingHours,
  }
}

export function visitValues(visitAt: Date, language: Language, timeZone: string): TokenValues {
  return {
    appointment_date: visitDate(visitAt, language, timeZone),
    appointment_time: visitTime(visitAt, language, timeZone),
  }
}
