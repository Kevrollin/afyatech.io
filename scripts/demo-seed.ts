// Fills the project with invented people, visits and conversations for a demonstration.
//   npm run demo:seed     first time
//   npm run demo:reset    removes the demonstration records and creates them again, dated from today
//
// The replies in the history are written by the real SMS engine and stored as "simulated". The dates
// are set back, so that lists and reports have some weeks to show.
import { randomUUID } from 'node:crypto'
import { addDays, dueDateFromLmp, wallClock } from '../supabase/functions/_shared/dates.ts'
import type { Database } from '../supabase/functions/_shared/database.types.ts'
import type { ConsentStatus, Language } from '../supabase/functions/_shared/domain.ts'
import { reminderText } from '../supabase/functions/_shared/reminders.ts'
import { countSegments } from '../supabase/functions/_shared/sms/encoding.ts'
import { converse, type ConversationStore, type Session } from '../supabase/functions/_shared/sms/engine.ts'
import { createConversationStore, loadSettings } from '../supabase/functions/_shared/store.ts'
import { templates } from './demo/content.ts'
import { facilities, mothers, staff } from './demo/people.ts'
import { adminClient, fail, loadEnv, must, required } from './lib.ts'

type Tables = Database['public']['Tables']
type Insert<T extends keyof Tables> = Tables[T]['Insert']

loadEnv()
const password = required('DEMO_PASSWORD')
const db = adminClient()
const settings = await loadSettings(db)
if (!settings.demoMode) fail('Demonstration mode is off in Settings. Demonstration records do not belong next to real ones.')

const started = new Date()
const { year, month, day } = wallClock(started, settings.timezone)
const today = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
/** A moment on a day relative to today, in Kenyan time. */
const at = (dayOffset: number, time: string) => new Date(`${addDays(today, dayOffset)}T${time}:00+03:00`)
/** Clinics are closed on Sundays: the visit moves to the Monday. */
const visitAt = (dayOffset: number, time: string) => {
  const moment = at(dayOffset, time)
  return wallClock(moment, settings.timezone).weekday === 0 ? at(dayOffset + 1, time) : moment
}
const phoneOf = (index: number) => `+2547000001${String(index + 1).padStart(2, '0')}`
const facilityIds = facilities.map((facility) => facility.id)

async function removeDemoRecords() {
  // Mothers of the two demonstration facilities, with everything that hangs off them.
  must(await db.from('mothers').delete().in('facility_id', facilityIds).select('id'), 'Removing mothers')
  // Messages of numbers that are not registered, also those from the sandbox of Africa's Talking.
  must(await db.from('message_logs').delete().is('mother_id', null).select('id'), 'Removing messages')
  must(await db.from('webhook_events').delete().eq('provider', 'simulator').select('id'), 'Removing events')
  must(await db.from('audit_logs').delete().in('facility_id', facilityIds).select('id'), 'Removing activity')
  // The demonstration texts and accounts are written again below, so their history starts again too.
  const texts = must(await db.from('message_templates').select('id').in('key', templates.map(({ key }) => key)), 'Reading content')
  const people = must(await db.from('profiles').select('id').in('email', staff.map(({ email }) => email)), 'Reading accounts')
  must(await db.from('audit_logs').delete().in('entity', ['message_templates', 'profiles'])
    .in('entity_id', [...texts, ...people].map(({ id }) => id)).select('id'), 'Removing the history of content and accounts')
}

const existing = must(await db.from('mothers').select('id').in('facility_id', facilityIds).limit(1), 'Looking for demonstration records')
if (existing.length) {
  if (!process.argv.includes('--reset')) fail('Demonstration records already exist. Use "npm run demo:reset" to start afresh.')
  await removeDemoRecords()
  console.log('Removed the previous demonstration records.')
}

// --- Facilities and staff --------------------------------------------------------------------------
must(await db.from('facilities').upsert(facilities).select('id'), 'Creating facilities')

const listed = await db.auth.admin.listUsers({ perPage: 1000 })
if (listed.error) fail(`Listing accounts failed: ${listed.error.message}`)
const accounts = listed.data.users
const staffIds = await Promise.all(staff.map(async (person) => {
  const known = accounts.find((account) => account.email === person.email)
  const saved = known
    ? await db.auth.admin.updateUserById(known.id, { password, ban_duration: 'none' })
    : await db.auth.admin.createUser({ email: person.email, password, email_confirm: true })
  if (saved.error) fail(`Creating the account ${person.email} failed: ${saved.error.message}`)
  const { user } = saved.data
  must(await db.from('profiles').upsert({
    id: user.id, email: person.email, full_name: person.name, role: person.role, status: 'active',
    facility_id: person.facility === null ? null : facilityIds[person.facility], must_change_password: false,
  }).select('id'), `Creating the profile of ${person.email}`)
  return user.id
}))
const [adminId, , , reviewerId] = staffIds as [string, string, string, string]
const nurseOf = (facility: number) => staffIds[facility + 1]!

// --- Content ---------------------------------------------------------------------------------------
const content = templates.flatMap((template, index) => (['en', 'sw'] as const).map((language): Insert<'message_templates'> => ({
  key: template.key, category: template.category, language, title: template[language][0], body: template[language][1],
  review_status: template.state, is_published: template.state === 'demo_approved', sort_order: (index + 1) * 10,
  review_note: template.state === 'demo_approved' ? 'Sample text for demonstrations. Pending review by a clinician.' : null,
  submitted_at: template.state === 'draft' ? null : started.toISOString(),
  reviewed_by: template.state === 'demo_approved' ? adminId : null,
  reviewed_at: template.state === 'demo_approved' ? started.toISOString() : null,
  created_by: reviewerId,
})))
must(await db.from('message_templates').upsert(content, { onConflict: 'key,language' }).select('id'), 'Creating content')

// --- Mothers, consent, pregnancies and visits --------------------------------------------------------
const motherIds: string[] = mothers.map(() => randomUUID())
const registeredAt = mothers.map((mother, i) => at(-mother.registered, `${String(8 + (i % 8)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}`))

must(await db.from('mothers').insert(mothers.map((mother, i): Insert<'mothers'> => ({
  id: motherIds[i], full_name: mother.name, phone: phoneOf(i), preferred_language: mother.language,
  facility_id: facilityIds[mother.facility]!, registered_by: nurseOf(mother.facility), created_at: registeredAt[i]!.toISOString(),
}))).select('id'), 'Creating mothers')

must(await db.from('consent_events').insert(mothers.flatMap((mother, i): Insert<'consent_events'>[] => mother.consent === 'not asked' ? [] : [{
  mother_id: motherIds[i]!, event_type: mother.consent === 'yes' ? 'opt_in' : 'decline', channel: 'dashboard',
  recorded_by: nurseOf(mother.facility), created_at: registeredAt[i]!.toISOString(),
  note: mother.consent === 'yes' ? 'Agreed at registration.' : 'Prefers a phone call.',
}])).select('id'), 'Recording consent')

const pregnancies = must(await db.from('pregnancies').insert(mothers.map((mother, i): Insert<'pregnancies'> => {
  const lmp = addDays(today, -(mother.weeks * 7 + (i % 7)))
  const basis = mother.basis ?? 'lmp'
  return {
    mother_id: motherIds[i]!, due_date_basis: basis, lmp_date: basis === 'lmp' ? lmp : null, due_date: dueDateFromLmp(lmp),
    recorded_by: nurseOf(mother.facility), created_at: registeredAt[i]!.toISOString(),
  }
})).select('id, mother_id'), 'Creating pregnancies')
const pregnancyOf = new Map(pregnancies.map((pregnancy) => [pregnancy.mother_id, pregnancy.id]))

const visits = mothers.flatMap((mother, i) => mother.visits.map(([dayOffset, time, type, outcome]) => ({ mother, i, at: visitAt(dayOffset, time), type, outcome, id: randomUUID() })))
must(await db.from('appointments').insert(visits.map((visit): Insert<'appointments'> => ({
  id: visit.id, mother_id: motherIds[visit.i]!, pregnancy_id: pregnancyOf.get(motherIds[visit.i]!), facility_id: facilityIds[visit.mother.facility]!,
  scheduled_at: visit.at.toISOString(), type: visit.type, status: visit.outcome ?? 'scheduled',
  created_by: nurseOf(visit.mother.facility), created_at: registeredAt[visit.i]!.toISOString(),
}))).select('id'), 'Creating visits')

// --- Conversations, in the order in which they happened ----------------------------------------------
const messages: Insert<'message_logs'>[] = []
const consentEvents: Insert<'consent_events'>[] = []
const consentAt = (i: number, moment: Date): ConsentStatus => {
  let status: ConsentStatus = mothers[i]!.consent === 'yes' ? 'opted_in' : mothers[i]!.consent === 'no' ? 'declined' : 'not_recorded'
  for (const event of consentEvents) {
    if (event.mother_id !== motherIds[i] || new Date(event.created_at!) > moment) continue
    if (event.event_type === 'opt_out') status = 'opted_out'
    if (event.event_type === 'opt_in' || event.event_type === 'reactivation_confirmed') status = 'opted_in'
  }
  return status
}
const outbound = (motherIndex: number, moment: Date, text: string, language: Language, extra: Partial<Insert<'message_logs'>>): Insert<'message_logs'> => ({
  id: randomUUID(), direction: 'outbound', kind: 'reply', provider: 'simulator', status: 'simulated', mother_id: motherIds[motherIndex]!,
  phone: phoneOf(motherIndex), body: text, language, segments: countSegments(text), created_at: moment.toISOString(), updated_at: moment.toISOString(), ...extra,
})

// One mother after the other would take a minute. Their conversations do not depend on each other.
await Promise.all(mothers.map(async (mother, i) => {
  let session: Session | null = null
  for (const [daysAgo, time, ...texts] of mother.texts ?? []) {
    let moment = at(-daysAgo, time)
    for (const text of texts) {
      const inboundId = randomUUID()
      const now = moment
      const real = createConversationStore(db, { now, inboundMessageId: inboundId, reviewStates: ['approved', 'demo_approved'] })
      // Reads come from the database. Writes are collected with their past dates.
      const store: ConversationStore = {
        ...real,
        findMother: async (phone) => {
          const found = await real.findMother(phone)
          return found && { ...found, consent: consentAt(i, now) }
        },
        getSession: async () => session,
        saveSession: async (_phone, _id, next) => { session = next },
        recordConsent: async (motherId, type) => {
          consentEvents.push({ id: randomUUID(), mother_id: motherId, event_type: type, channel: 'sms', message_id: inboundId, created_at: now.toISOString() })
        },
        nextVisit: async (_motherId, after) => {
          const next = visits.filter((visit) => visit.i === i && visit.at > after).sort((a, b) => a.at.getTime() - b.at.getTime())[0]
          return next ? { id: next.id, at: next.at, facility: (await real.findMother(phoneOf(i)))!.facility } : null
        },
      }
      const { command, replies } = await converse({ phone: phoneOf(i), text, now }, store, settings)
      messages.push({
        id: inboundId, direction: 'inbound', kind: 'command', provider: 'simulator', status: 'received', mother_id: motherIds[i]!,
        phone: phoneOf(i), body: text, command, created_at: now.toISOString(), updated_at: now.toISOString(),
      })
      replies.forEach((reply, n) => messages.push(outbound(i, new Date(now.getTime() + (n + 2) * 1000), reply.text, reply.language, {
        reply_to_id: inboundId, template_id: reply.templateId, appointment_id: reply.appointmentId,
      })))
      moment = new Date(moment.getTime() + 95_000)
    }
  }
}))

// --- Reminders of visits that have already taken place -------------------------------------------------
const reminderTemplates = async (language: Language) => must(await db.from('message_templates').select('id, key, body')
  .eq('category', 'appointment_reminder').eq('language', language).eq('is_published', true), 'Reading the reminder text')
const reminderTexts = { en: await reminderTemplates('en'), sw: await reminderTemplates('sw') }
const reminders: Insert<'scheduled_messages'>[] = []
for (const visit of visits.filter((item) => item.outcome)) {
  const facility = facilities[visit.mother.facility]!
  const due = new Date(visit.at.getTime() - 24 * 3_600_000)
  const optedIn = consentAt(visit.i, due) === 'opted_in'
  const { text, templateId } = reminderText({
    id: '', attempts: 1, appointmentId: visit.id, visitAt: visit.at, visitStatus: 'scheduled', visitUnchanged: true, motherId: motherIds[visit.i]!,
    motherStatus: 'active', phone: phoneOf(visit.i), language: visit.mother.language,
    facility: { name: facility.name, phone: facility.phone, location: facility.location, openingHours: null, openingHoursSw: null, noteEn: null, noteSw: null },
  }, reminderTexts[visit.mother.language], settings.timezone)
  const reason = optedIn ? 'Handled by the simulator. No SMS left the system.' : 'Not sent: the mother has opted out.'
  const message = outbound(visit.i, due, text, visit.mother.language, {
    kind: 'reminder', template_id: templateId, appointment_id: visit.id, ...(optedIn ? {} : { status: 'blocked' as const, error_message: reason }),
  })
  messages.push(message)
  reminders.push({
    appointment_id: visit.id, mother_id: motherIds[visit.i]!, appointment_time: visit.at.toISOString(), scheduled_for: due.toISOString(),
    status: optedIn ? 'simulated' : 'skipped', attempts: 1, last_attempt_at: due.toISOString(), processed_at: due.toISOString(), outcome_reason: reason,
    message_id: message.id, idempotency_key: `${visit.id}:1:${visit.at.getTime() / 1000}`, created_at: registeredAt[visit.i]!.toISOString(),
  })
}

must(await db.from('message_logs').insert(messages.filter((message) => message.direction === 'inbound')).select('id'), 'Creating incoming messages')
must(await db.from('message_logs').insert(messages.filter((message) => message.direction === 'outbound')).select('id'), 'Creating outgoing messages')
if (consentEvents.length) must(await db.from('consent_events').insert(consentEvents).select('id'), 'Recording consent by SMS')
must(await db.from('scheduled_messages').insert(reminders).select('id'), 'Creating past reminders')

// --- The activity log says who did what: set it to the same invented past --------------------------------
const bySms = new Map(consentEvents.map((event) => [event.id, event.created_at]))
const SETUP = new Set(['facilities', 'profiles', 'message_templates'])
const setupValues = { actor_id: adminId, actor_name: staff[0]!.name, actor_role: staff[0]!.role, created_at: at(-40, '08:00').toISOString() }
const log = must(await db.from('audit_logs').select('id, entity, entity_id, mother_id').gte('created_at', new Date(started.getTime() - 60_000).toISOString()).is('actor_id', null).limit(1000), 'Reading the activity log')
const setupIds = log.filter((row) => SETUP.has(row.entity)).map((row) => row.id)
if (setupIds.length) must(await db.from('audit_logs').update(setupValues).in('id', setupIds).select('id'), 'Dating the setup')
const updates = log.flatMap((row) => {
  const i = motherIds.indexOf(row.mother_id ?? '')
  if (i < 0) return []
  // The mother herself decided this, in the conversation of that day.
  if (row.entity_id && bySms.has(row.entity_id)) return [{ id: row.id, values: { created_at: bySms.get(row.entity_id) } }]
  const person = staff[mothers[i]!.facility + 1]!
  return [{
    id: row.id,
    values: { actor_id: nurseOf(mothers[i]!.facility), actor_name: person.name, actor_role: person.role, created_at: registeredAt[i]!.toISOString() },
  }]
})
for (let i = 0; i < updates.length; i += 20) {
  await Promise.all(updates.slice(i, i + 20).map(async ({ id, values }) =>
    must(await db.from('audit_logs').update(values).eq('id', id).select('id'), 'Dating the activity log')))
}

console.log(`
Demonstration records created. Everybody in them is invented.
  ${facilities.length} facilities, ${mothers.length} mothers, ${visits.length} visits, ${messages.length} messages, ${content.length} content texts

Sign in with one of these accounts and the DEMO_PASSWORD from .env:
${staff.map((person) => `  ${person.email.padEnd(34)} ${person.role.replace('_', ' ')}`).join('\n')}
`)
