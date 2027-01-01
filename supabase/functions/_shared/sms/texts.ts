import type { Language } from '../domain.ts'

/**
 * Fixed wording of the service itself: menus, confirmations and the safe answers used when no
 * approved content exists. Health information is not written here. It comes from approved templates.
 */
export interface SystemTexts {
  menu: string
  help: string
  nextVisit: (visit: { date: string; time: string; facility: string; phone: string | null }) => string
  noVisit: (facility: { name: string; phone: string | null }) => string
  moreEducation: string
  noEducation: string
  seekCare: (facility: { name: string; phone: string | null }) => string
  phoneLabel: string
  hoursLabel: string
  stopped: string
  alreadyStopped: string
  confirmStart: string
  started: string
  alreadyStarted: string
  nothingToConfirm: string
  startFirst: string
  stoppedNotice: string
  consentNeeded: string
  notUnderstood: string
  unregistered: string
  unregisteredStop: string
  reminder: (visit: { date: string; time: string; facility: string }) => string
}

const en: SystemTexts = {
  menu: [
    'Welcome to AfyaTech Maternal Health Support. Reply with:',
    '1 - Appointment information',
    '2 - Pregnancy education',
    '3 - Warning signs and referral information',
    '4 - Facility information',
    'Reply HELP for assistance. Reply STOP to unsubscribe.',
  ].join('\n'),
  help: 'AfyaTech sends visit reminders and health information by SMS. Reply MENU for options, 1 for your next visit or STOP to unsubscribe. This service does not give a diagnosis or emergency help. If you feel unwell, go to the nearest health facility.',
  nextVisit: ({ date, time, facility, phone }) =>
    `Your next visit is on ${date} at ${time} at ${facility}. To change it, ${phone ? `call ${phone}` : 'contact the facility'}. Reply MENU for options.`,
  noVisit: ({ name, phone }) =>
    `No upcoming visit is recorded for you. If you expected one, please contact ${name}${phone ? ` on ${phone}` : ''}. Reply MENU for options.`,
  moreEducation: 'Reply 2 for more or MENU for options.',
  noEducation: 'No approved health information is available right now. Please ask at your health facility. Reply MENU for options.',
  seekCare: ({ name, phone }) =>
    `If you feel unwell or something worries you, go to the nearest health facility now${phone ? ` or call ${name} on ${phone}` : ''}. Do not wait for an SMS. AfyaTech cannot give a diagnosis.`,
  phoneLabel: 'Phone',
  hoursLabel: 'Open',
  stopped: 'You have stopped AfyaTech messages. You will not receive reminders or health information. To start again, reply START. If you feel unwell, go to the nearest health facility.',
  alreadyStopped: 'AfyaTech messages are already stopped for this number. To start again, reply START.',
  confirmStart: 'Do you want to receive visit reminders and health information from AfyaTech? Reply YES to confirm. You can stop at any time by replying STOP.',
  started: 'Thank you. You will now receive AfyaTech messages. Reply MENU for options or STOP to unsubscribe.',
  alreadyStarted: 'You already receive AfyaTech messages. Reply MENU for options or STOP to unsubscribe.',
  nothingToConfirm: 'There is nothing to confirm right now. Reply MENU for options.',
  startFirst: 'To receive AfyaTech messages, please reply START first.',
  stoppedNotice: 'You have stopped AfyaTech messages, so we cannot send this. Reply START to receive messages again. If you feel unwell, go to the nearest health facility.',
  consentNeeded: 'We need your agreement before we send you information. Reply START to receive AfyaTech messages. If you feel unwell, go to the nearest health facility.',
  notUnderstood: 'Sorry, we did not understand your message. Reply MENU for options or HELP for assistance. This service cannot answer health questions. If you feel unwell or are worried, go to the nearest health facility now.',
  unregistered: 'AfyaTech is an SMS service for mothers registered at participating health facilities. This number is not registered. To join, ask at a participating facility. If you feel unwell, go to the nearest health facility.',
  unregisteredStop: 'This number is not registered with AfyaTech, so it will not receive messages from us.',
  reminder: ({ date, time, facility }) =>
    `AfyaTech reminder: you have a clinic visit on ${date} at ${time} at ${facility}. Reply 1 for details or STOP to unsubscribe.`,
}

const sw: SystemTexts = {
  menu: [
    'Karibu AfyaTech, huduma ya taarifa za afya ya uzazi. Jibu kwa:',
    '1 - Taarifa za miadi yako',
    '2 - Elimu ya ujauzito',
    '3 - Dalili za hatari na taarifa za rufaa',
    '4 - Taarifa za kituo cha afya',
    'Jibu MSAADA kwa usaidizi. Jibu ACHA kusitisha ujumbe.',
  ].join('\n'),
  help: 'AfyaTech hutuma vikumbusho vya miadi na taarifa za afya kwa SMS. Jibu ORODHA kuona chaguo, 1 kwa miadi yako ijayo au ACHA kusitisha. Huduma hii haitambui ugonjwa wala haitoi msaada wa dharura. Ukijisikia vibaya, nenda kituo cha afya kilicho karibu.',
  nextVisit: ({ date, time, facility, phone }) =>
    `Miadi yako ijayo ni ${date}, ${time}, ${facility}. Ili kubadilisha, ${phone ? `piga simu ${phone}` : 'wasiliana na kituo'}. Jibu ORODHA kuona chaguo.`,
  noVisit: ({ name, phone }) =>
    `Hakuna miadi ijayo iliyorekodiwa kwako. Ikiwa ulitarajia miadi, tafadhali wasiliana na ${name}${phone ? ` kwa ${phone}` : ''}. Jibu ORODHA kuona chaguo.`,
  moreEducation: 'Jibu 2 kwa taarifa zaidi au ORODHA kuona chaguo.',
  noEducation: 'Kwa sasa hakuna taarifa za afya zilizoidhinishwa. Tafadhali uliza katika kituo chako cha afya. Jibu ORODHA kuona chaguo.',
  seekCare: ({ name, phone }) =>
    `Ukijisikia vibaya au ukiwa na wasiwasi wowote, nenda kituo cha afya kilicho karibu sasa hivi${phone ? ` au piga simu ${name} kwa ${phone}` : ''}. Usisubiri SMS. AfyaTech haiwezi kutambua ugonjwa.`,
  phoneLabel: 'Simu',
  hoursLabel: 'Saa za kazi',
  stopped: 'Umesitisha ujumbe wa AfyaTech. Hutapokea vikumbusho wala taarifa za afya. Ili kuanza tena, jibu ANZA. Ukijisikia vibaya, nenda kituo cha afya kilicho karibu.',
  alreadyStopped: 'Ujumbe wa AfyaTech tayari umesitishwa kwa nambari hii. Ili kuanza tena, jibu ANZA.',
  confirmStart: 'Je, ungependa kupokea vikumbusho vya miadi na taarifa za afya kutoka AfyaTech? Jibu NDIO kuthibitisha. Unaweza kusitisha wakati wowote kwa kujibu ACHA.',
  started: 'Asante. Sasa utapokea ujumbe wa AfyaTech. Jibu ORODHA kuona chaguo au ACHA kusitisha.',
  alreadyStarted: 'Tayari unapokea ujumbe wa AfyaTech. Jibu ORODHA kuona chaguo au ACHA kusitisha.',
  nothingToConfirm: 'Hakuna cha kuthibitisha kwa sasa. Jibu ORODHA kuona chaguo.',
  startFirst: 'Ili kupokea ujumbe wa AfyaTech, tafadhali jibu ANZA kwanza.',
  stoppedNotice: 'Ulisitisha ujumbe wa AfyaTech, kwa hivyo hatuwezi kutuma taarifa hii. Jibu ANZA ili kupokea ujumbe tena. Ukijisikia vibaya, nenda kituo cha afya kilicho karibu.',
  consentNeeded: 'Tunahitaji idhini yako kabla ya kukutumia taarifa. Jibu ANZA ili kupokea ujumbe wa AfyaTech. Ukijisikia vibaya, nenda kituo cha afya kilicho karibu.',
  notUnderstood: 'Samahani, hatukuelewa ujumbe wako. Jibu ORODHA kuona chaguo au MSAADA kwa usaidizi. Huduma hii haiwezi kujibu maswali ya afya. Ukijisikia vibaya au ukiwa na wasiwasi, nenda kituo cha afya kilicho karibu sasa hivi.',
  unregistered: 'AfyaTech ni huduma ya SMS kwa akina mama waliosajiliwa katika vituo vya afya vinavyoshiriki. Nambari hii haijasajiliwa. Ili kujiunga, uliza katika kituo kinachoshiriki. Ukijisikia vibaya, nenda kituo cha afya kilicho karibu.',
  unregisteredStop: 'Nambari hii haijasajiliwa na AfyaTech, kwa hivyo haitapokea ujumbe kutoka kwetu.',
  reminder: ({ date, time, facility }) =>
    `Kikumbusho cha AfyaTech: una miadi ${date}, ${time}, ${facility}. Jibu 1 kwa maelezo au ACHA kusitisha.`,
}

export const systemTexts: Record<Language, SystemTexts> = { en, sw }
