import { visitDate, visitTime } from '../dates.ts'
import type { ConsentEventType, ConsentStatus, ContentCategory, Facility, Language, Settings, Template } from '../domain.ts'
import { formatPhone } from '../phone.ts'
import { type Command, parseCommand } from './commands.ts'
import { facilityValues, renderTemplate } from './templates.ts'
import { systemTexts } from './texts.ts'

/**
 * The SMS conversation. It decides what to answer and which consent event to record, and nothing
 * else. It does not know whether a message came from the simulator or from Africa's Talking, and it
 * reaches data only through the ConversationStore, which makes it testable without a database.
 */

export interface Mother {
  id: string
  language: Language
  consent: ConsentStatus
  facility: Facility
}

export interface Session {
  awaitingReactivation: boolean
  lastEducationKey: string | null
}

export interface ConversationStore {
  findMother(phone: string): Promise<Mother | null>
  /** The current session, or null when there is none or it has expired. */
  getSession(phone: string): Promise<Session | null>
  saveSession(phone: string, motherId: string, session: Session): Promise<void>
  /** Recording the event is what changes the consent status. */
  recordConsent(motherId: string, type: ConsentEventType): Promise<void>
  nextVisit(motherId: string, after: Date): Promise<{ id: string; at: Date; facility: Facility } | null>
  /** Published and approved content only, in the order it should be sent. */
  approvedTemplates(categories: ContentCategory[], language: Language): Promise<Template[]>
}

export interface Reply {
  text: string
  language: Language
  templateId?: string
  appointmentId?: string
}

export interface Conversation {
  command: Command
  replies: Reply[]
}

const EDUCATION: ContentCategory[] = ['antenatal_care', 'pregnancy_education', 'maternal_wellbeing']
const NEW_SESSION: Session = { awaitingReactivation: false, lastEducationKey: null }

export async function converse(
  input: { phone: string; text: string; now: Date },
  store: ConversationStore,
  settings: Settings,
): Promise<Conversation> {
  const { command, language: keywordLanguage } = parseCommand(input.text)
  const mother = await store.findMother(input.phone)
  const language = keywordLanguage ?? mother?.language ?? settings.defaultLanguage
  const texts = systemTexts[language]
  const say = (text: string, extra: Partial<Reply> = {}): Conversation => ({
    command, replies: [{ text, language, ...extra }],
  })

  // Nothing here may reveal whether a number belongs to somebody, or to which facility.
  if (!mother) return say(command === 'STOP' ? texts.unregisteredStop : texts.unregistered)

  const session = (await store.getSession(input.phone)) ?? NEW_SESSION

  // Consent commands come first and work in every state.
  switch (command) {
    case 'STOP':
      if (session.awaitingReactivation) await store.saveSession(input.phone, mother.id, NEW_SESSION)
      if (mother.consent === 'opted_out') return say(texts.alreadyStopped)
      await store.recordConsent(mother.id, 'opt_out')
      return say(texts.stopped)

    case 'START':
      if (mother.consent === 'opted_in') return say(texts.alreadyStarted)
      await store.recordConsent(mother.id, 'reactivation_requested')
      await store.saveSession(input.phone, mother.id, { ...session, awaitingReactivation: true })
      return say(texts.confirmStart)

    case 'YES':
      if (mother.consent === 'opted_in') return say(texts.nothingToConfirm)
      if (!session.awaitingReactivation) return say(texts.startFirst)
      await store.recordConsent(mother.id, mother.consent === 'opted_out' ? 'reactivation_confirmed' : 'opt_in')
      await store.saveSession(input.phone, mother.id, { ...session, awaitingReactivation: false })
      return say(texts.started)
  }

  if (mother.consent === 'opted_out') return say(texts.stoppedNotice)
  if (mother.consent !== 'opted_in') return say(texts.consentNeeded)

  const home = { name: mother.facility.name, phone: mother.facility.phone ? formatPhone(mother.facility.phone) : null }
  const render = (template: Template) => {
    const text = renderTemplate(template.body, facilityValues(mother.facility, language))
    return text ? { text, language, templateId: template.id } : null
  }

  switch (command) {
    case 'MENU':
      return say(texts.menu)

    case 'HELP':
      return say(texts.help)

    case 'APPOINTMENT': {
      const visit = await store.nextVisit(mother.id, input.now)
      if (!visit) return say(texts.noVisit(home))
      return say(
        texts.nextVisit({
          date: visitDate(visit.at, language, settings.timezone),
          time: visitTime(visit.at, language, settings.timezone),
          facility: visit.facility.name,
          phone: visit.facility.phone ? formatPhone(visit.facility.phone) : null,
        }),
        { appointmentId: visit.id },
      )
    }

    case 'EDUCATION': {
      // Each "2" brings the message after the last one, and starts over at the end of the list.
      const templates = await store.approvedTemplates(EDUCATION, language)
      const start = templates.findIndex((template) => template.key === session.lastEducationKey) + 1
      for (let offset = 0; offset < templates.length; offset++) {
        const template = templates[(start + offset) % templates.length]!
        const reply = render(template)
        if (!reply) continue
        await store.saveSession(input.phone, mother.id, { ...session, lastEducationKey: template.key })
        return { command, replies: [{ ...reply, text: `${reply.text}\n${texts.moreEducation}` }] }
      }
      return say(texts.noEducation)
    }

    case 'WARNING_SIGNS': {
      const [warnings, referral] = await Promise.all([
        store.approvedTemplates(['warning_signs'], language),
        store.approvedTemplates(['referral_information'], language),
      ])
      const signs = warnings.map(render).find(Boolean)
      const where = referral.map(render).find(Boolean) ?? { text: texts.seekCare(home), language }
      return { command, replies: signs ? [signs, where] : [where] }
    }

    case 'FACILITY': {
      const reply = facilityReply(mother.facility, await store.approvedTemplates(['facility_information'], language), language)
      return { command, replies: [{ ...reply, language }] }
    }

    default:
      return say(texts.notUnderstood)
  }
}

/** The answer to option 4. The dashboard uses it too, to show staff what mothers will read. */
export function facilityReply(facility: Facility, templates: Template[], language: Language): { text: string; templateId?: string } {
  const values = facilityValues(facility, language)
  const note = language === 'sw' ? facility.noteSw : facility.noteEn
  const withNote = (text: string) => (note ? `${text}\n${note}` : text)
  for (const template of templates) {
    const text = renderTemplate(template.body, values)
    if (text) return { text: withNote(text), templateId: template.id }
  }
  // Without a usable template: whatever is recorded, leaving out the rest.
  const texts = systemTexts[language]
  return {
    text: withNote([
      [facility.name, facility.location].filter(Boolean).join(', ') + '.',
      values.facility_phone && `${texts.phoneLabel}: ${values.facility_phone}.`,
      values.facility_hours && `${texts.hoursLabel}: ${values.facility_hours}.`,
    ].filter(Boolean).join(' ')),
  }
}
