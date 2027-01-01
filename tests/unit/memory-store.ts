import type { ContentCategory, Facility, Language, Settings } from '@shared/domain.ts'
import { converse, type ConversationStore, type Mother, type Session } from '@shared/sms/engine.ts'

export const facility: Facility = {
  name: 'Kisima Demo Health Centre', location: 'Kisima Town', phone: '+254700000901',
  openingHours: 'Mon-Fri 8:00 AM - 5:00 PM', openingHoursSw: 'Jumatatu-Ijumaa 8:00 AM - 5:00 PM',
  noteEn: null, noteSw: null,
}

export const settings: Settings = { demoMode: true, defaultLanguage: 'en', timezone: 'Africa/Nairobi', maxSendAttempts: 3 }

export interface StoredTemplate { id: string; key: string; category: ContentCategory; language: Language; body: string }

export const PHONE = '+254700000101'
export const NOW = new Date('2027-01-01T09:00:00+03:00')

/** Stands in for the database, with the same rules for consent as the real one. */
export class MemoryStore implements ConversationStore {
  mothers = new Map<string, Mother>()
  sessions = new Map<string, Session>()
  consentEvents: string[] = []
  visits: { id: string; at: Date; facility: Facility }[] = []
  templates: StoredTemplate[] = []

  constructor(mother: Partial<Mother> = {}) {
    this.mothers.set(PHONE, { id: 'm1', language: 'en', consent: 'opted_in', facility, ...mother })
  }
  get mother() {
    return this.mothers.get(PHONE)!
  }

  async findMother(phone: string) {
    const mother = this.mothers.get(phone)
    return mother ? { ...mother } : null
  }
  async getSession(phone: string) {
    return this.sessions.get(phone) ?? null
  }
  async saveSession(phone: string, _motherId: string, session: Session) {
    this.sessions.set(phone, session)
  }
  async recordConsent(_motherId: string, type: string) {
    this.consentEvents.push(type)
    if (type === 'opt_out') this.mother.consent = 'opted_out'
    if (type === 'opt_in' || type === 'reactivation_confirmed') this.mother.consent = 'opted_in'
  }
  async nextVisit(_motherId: string, after: Date) {
    return this.visits.filter((visit) => visit.at > after).sort((a, b) => a.at.getTime() - b.at.getTime())[0] ?? null
  }
  async approvedTemplates(categories: ContentCategory[], language: Language) {
    return this.templates.filter((t) => categories.includes(t.category) && t.language === language)
  }

  /** Sends a text and gives back the reply texts. */
  async send(text: string, phone = PHONE) {
    const { command, replies } = await converse({ phone, text, now: NOW }, this, settings)
    return { command, replies, text: replies.map((reply) => reply.text).join('\n---\n'), language: replies[0]?.language }
  }
}
