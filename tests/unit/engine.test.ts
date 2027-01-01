import { describe, expect, it } from 'vitest'
import { parseCommand } from '@shared/sms/commands.ts'
import { countSegments, unsupportedCharacters } from '@shared/sms/encoding.ts'
import { systemTexts } from '@shared/sms/texts.ts'
import { facility, MemoryStore } from './memory-store'

describe('reading commands', () => {
  it.each([
    ['MENU', 'MENU', null], ['  menu ', 'MENU', null], ['Menu.', 'MENU', null], ['ORODHA', 'MENU', 'sw'],
    ['help', 'HELP', null], ['Msaada!', 'HELP', 'sw'],
    ['1', 'APPOINTMENT', null], [' 2. ', 'EDUCATION', null], ['(3)', 'WARNING_SIGNS', null], ['"4"', 'FACILITY', null],
    ['Stop', 'STOP', null], ['STOP sending me messages', 'STOP', null], ['stop all', 'STOP', null], ['Unsubscribe', 'STOP', null],
    ['acha', 'STOP', 'sw'], ['Acha kunitumia ujumbe', 'STOP', 'sw'],
    ['start', 'START', null], ['ANZA', 'START', 'sw'], ['yes', 'YES', null], ['Ndio', 'YES', 'sw'], ['ndiyo.', 'YES', 'sw'],
  ])('reads %j as %s', (text, command, language) => {
    expect(parseCommand(text)).toEqual({ command, language })
  })

  it.each(['', '   ', '???', '5', '12', '2 weeks of pain', '3 days bleeding', 'I am bleeding', 'yes I have a headache', 'menuu', '😀', 'constructor', '__proto__'])(
    'does not guess what %j means', (text) => {
      expect(parseCommand(text).command).toBe('UNKNOWN')
    })
})

describe('a registered mother who agreed to messages', () => {
  it('gets the menu in her language, whichever English word or number she uses', async () => {
    expect((await new MemoryStore().send('menu')).text).toBe(systemTexts.en.menu)
    expect((await new MemoryStore({ language: 'sw' }).send('MENU')).text).toBe(systemTexts.sw.menu)
  })

  it('gets Kiswahili for one reply when she writes a Kiswahili word', async () => {
    const store = new MemoryStore()
    expect((await store.send('ORODHA')).text).toBe(systemTexts.sw.menu)
    expect((await store.send('HELP')).text).toBe(systemTexts.en.help)
  })

  it('gets her next visit with date, time and facility', async () => {
    const store = new MemoryStore()
    store.visits = [
      { id: 'past', at: new Date('2026-12-01T09:00:00+03:00'), facility },
      { id: 'later', at: new Date('2027-02-03T09:00:00+03:00'), facility },
      { id: 'next', at: new Date('2027-01-06T09:00:00+03:00'), facility },
    ]
    const reply = await store.send('1')
    expect(reply.text).toBe('Your next visit is on Wednesday 6 January 2027 at 9:00 AM at Kisima Demo Health Centre. To change it, call 0700 000 901. Reply MENU for options.')
    expect(reply.replies[0]!.appointmentId).toBe('next')
  })

  it('gets the visit time in Kiswahili without two possible readings', async () => {
    const store = new MemoryStore({ language: 'sw' })
    store.visits = [{ id: 'v', at: new Date('2027-01-06T14:30:00+03:00'), facility }]
    expect((await store.send('1')).text).toContain('Jumatano 6 Januari 2027, saa 8:30 mchana (2:30 PM), Kisima Demo Health Centre')
  })

  it('is told clearly when no visit is recorded', async () => {
    expect((await new MemoryStore().send('1')).text).toMatch(/^No upcoming visit is recorded for you\./)
  })

  it('gets a different education message each time, and then starts over', async () => {
    const store = new MemoryStore()
    store.templates = [
      { id: 't1', key: 'visits', category: 'antenatal_care', language: 'en', body: 'First message.' },
      { id: 't2', key: 'visits', category: 'antenatal_care', language: 'sw', body: 'Ujumbe wa kwanza.' },
      { id: 't3', key: 'rest', category: 'maternal_wellbeing', language: 'en', body: 'Second message.' },
    ]
    const seen = []
    for (let i = 0; i < 3; i++) seen.push((await store.send('2')).replies[0]!.templateId)
    expect(seen).toEqual(['t1', 't3', 't1'])
    expect((await store.send('2')).text).toBe('Second message.\nReply 2 for more or MENU for options.')
  })

  it('gets approved warning signs and where to go, as two messages', async () => {
    const store = new MemoryStore()
    store.templates = [
      { id: 'w', key: 'signs', category: 'warning_signs', language: 'en', body: 'Approved warning signs.' },
      { id: 'r', key: 'referral', category: 'referral_information', language: 'en', body: 'Call {facility_name} on {facility_phone}.' },
    ]
    const { replies } = await store.send('3')
    expect(replies).toEqual([
      { text: 'Approved warning signs.', language: 'en', templateId: 'w' },
      { text: 'Call Kisima Demo Health Centre on 0700 000 901.', language: 'en', templateId: 'r' },
    ])
  })

  it('gets safe advice to seek care when no approved content exists', async () => {
    const signs = await new MemoryStore().send('3')
    expect(signs.replies).toHaveLength(1)
    expect(signs.text).toContain('go to the nearest health facility now or call Kisima Demo Health Centre on 0700 000 901')
    expect(signs.text).toContain('cannot give a diagnosis')
    expect((await new MemoryStore().send('2')).text).toBe(systemTexts.en.noEducation)
  })

  it('gets facility details, and never a message with a gap in it', async () => {
    const store = new MemoryStore()
    const template = { id: 'f', key: 'info', category: 'facility_information' as const, language: 'en' as const, body: 'Visit {facility_name}. Phone: {facility_phone}.' }
    store.templates = [template]
    expect((await store.send('4')).text).toBe('Visit Kisima Demo Health Centre. Phone: 0700 000 901.')
    store.mother.facility = { ...facility, phone: null, noteEn: 'Closed on public holidays.' }
    expect((await store.send('4')).text).toBe('Kisima Demo Health Centre, Kisima Town. Open: Mon-Fri 8:00 AM - 5:00 PM.\nClosed on public holidays.')
  })

  it.each(['I am bleeding, what should I do?', '7', '', '2 weeks of pain'])('is pointed to a health facility when she writes %j', async (text) => {
    const reply = await new MemoryStore().send(text)
    expect(reply.command).toBe('UNKNOWN')
    expect(reply.text).toContain('go to the nearest health facility now')
  })
})

describe('consent', () => {
  it('ends with STOP or ACHA, and then nothing else is answered with information', async () => {
    for (const word of ['STOP', 'ACHA']) {
      const store = new MemoryStore()
      store.visits = [{ id: 'v', at: new Date('2027-01-06T09:00:00+03:00'), facility }]
      await store.send(word)
      expect(store.mother.consent).toBe('opted_out')
      for (const text of ['MENU', '1', '2', '3', '4', 'HELP', 'hello']) {
        expect((await store.send(text)).text, text).toBe(systemTexts.en.stoppedNotice)
      }
    }
  })

  it('needs START and then YES to come back', async () => {
    const store = new MemoryStore({ consent: 'opted_out' })
    expect((await store.send('YES')).text).toBe(systemTexts.en.startFirst)
    expect((await store.send('START')).text).toBe(systemTexts.en.confirmStart)
    expect(store.mother.consent).toBe('opted_out')
    expect((await store.send('MENU')).text).toBe(systemTexts.en.stoppedNotice)
    expect((await store.send('YES')).text).toBe(systemTexts.en.started)
    expect(store.mother.consent).toBe('opted_in')
    expect(store.consentEvents).toEqual(['reactivation_requested', 'reactivation_confirmed'])
  })

  it('works the same way in Kiswahili', async () => {
    const store = new MemoryStore({ consent: 'opted_out' })
    expect((await store.send('Anza')).text).toBe(systemTexts.sw.confirmStart)
    expect((await store.send('Ndiyo')).text).toBe(systemTexts.sw.started)
    expect(store.mother.consent).toBe('opted_in')
  })

  it('forgets a pending START when she writes STOP', async () => {
    const store = new MemoryStore({ consent: 'opted_out' })
    await store.send('START')
    await store.send('STOP')
    expect((await store.send('YES')).text).toBe(systemTexts.en.startFirst)
    expect(store.mother.consent).toBe('opted_out')
  })

  it.each(['not_recorded', 'declined'] as const)('is asked for first when it is %s', async (consent) => {
    const store = new MemoryStore({ consent })
    expect((await store.send('1')).text).toBe(systemTexts.en.consentNeeded)
    await store.send('START')
    await store.send('YES')
    expect(store.consentEvents).toEqual(['reactivation_requested', 'opt_in'])
  })

  it('records nothing twice', async () => {
    const store = new MemoryStore()
    await store.send('START')
    await store.send('YES')
    expect(store.consentEvents).toEqual([])
    await store.send('STOP')
    expect((await store.send('STOP')).text).toBe(systemTexts.en.alreadyStopped)
    expect(store.consentEvents).toEqual(['opt_out'])
  })
})

describe('an unregistered number', () => {
  it.each(['MENU', '1', '3', 'HELP', 'START', 'YES', 'hello'])('learns nothing private from %s', async (text) => {
    const store = new MemoryStore()
    expect((await store.send(text, '+254700000999')).text).toBe(systemTexts.en.unregistered)
    expect(store.consentEvents).toEqual([])
  })

  it('is answered in Kiswahili when it writes a Kiswahili word', async () => {
    expect((await new MemoryStore().send('ORODHA', '+254700000999')).text).toBe(systemTexts.sw.unregistered)
    expect((await new MemoryStore().send('ACHA', '+254700000999')).text).toBe(systemTexts.sw.unregisteredStop)
  })
})

describe('wording', () => {
  const samples = { date: 'Wednesday 6 January 2027', time: 'saa 3:00 asubuhi (9:00 AM)', facility: 'Kisima Demo Health Centre', name: 'Kisima Demo Health Centre', phone: '0700 000 901' }
  const all = Object.entries(systemTexts).flatMap(([language, texts]) =>
    Object.entries(texts).map(([key, value]) => [`${language}.${key}`, typeof value === 'function' ? value(samples as never) : value] as const))

  it.each(all)('%s fits the SMS alphabet and at most two parts', (_, text) => {
    expect(unsupportedCharacters(text)).toEqual([])
    expect(countSegments(text)).toBeLessThanOrEqual(2)
  })

  // Reminders are the most frequent message, so a second part would double the cost of the service.
  it('keeps reminders within one part, also with the longest dates', () => {
    const visit = { facility: 'Kisima Demo Health Centre' }
    expect(countSegments(systemTexts.en.reminder({ ...visit, date: 'Wednesday 22 September 2027', time: '10:30 AM' }))).toBe(1)
    expect(countSegments(systemTexts.sw.reminder({ ...visit, date: 'Alhamisi 23 Septemba 2027', time: 'saa 4:30 asubuhi (10:30 AM)' }))).toBe(1)
  })

  it('has the same messages in both languages', () => {
    expect(Object.keys(systemTexts.sw)).toEqual(Object.keys(systemTexts.en))
  })

  it('counts parts the way mobile networks do', () => {
    expect([countSegments('a'.repeat(160)), countSegments('a'.repeat(161)), countSegments('a'.repeat(306)), countSegments('a'.repeat(307))]).toEqual([1, 2, 2, 3])
    expect([countSegments('€'.repeat(80)), countSegments('€'.repeat(81))]).toEqual([1, 2])
    expect([countSegments('ŵ'.repeat(70)), countSegments('ŵ'.repeat(71))]).toEqual([1, 2])
  })
})

