import type { Database } from '../../supabase/functions/_shared/database.types.ts'

type Enums = Database['public']['Enums']

export interface DemoTemplate {
  key: string
  category: Enums['content_category']
  state: 'demo_approved' | 'pending_review' | 'draft'
  en: [title: string, body: string]
  sw: [title: string, body: string]
}

/**
 * Sample SMS content for demonstrations. General, cautious wording that sends mothers to a health
 * worker. It has NOT been reviewed by a clinician, and the system labels it accordingly.
 */
export const templates: DemoTemplate[] = [
  {
    key: 'clinic_visits', category: 'antenatal_care', state: 'demo_approved',
    en: ['Keep your clinic visits', 'Go to all your antenatal clinic visits, even when you feel well. Each visit lets the health worker check on you and your baby. Carry your clinic booklet.'],
    sw: ['Hudhuria kliniki', 'Hudhuria miadi yako yote ya kliniki ya wajawazito, hata unapojisikia vizuri. Kila ziara humwezesha mhudumu wa afya kukagua hali yako na ya mtoto. Beba kitabu chako cha kliniki.'],
  },
  {
    key: 'questions_for_the_clinic', category: 'antenatal_care', state: 'demo_approved',
    en: ['Bring your questions', 'Before your next clinic visit, write down anything you want to ask. The health worker is there to answer, and no question is too small.'],
    sw: ['Uliza maswali yako', 'Kabla ya miadi yako ijayo ya kliniki, andika maswali unayotaka kuuliza. Mhudumu wa afya yupo ili kukujibu, na hakuna swali dogo.'],
  },
  {
    key: 'medicines', category: 'pregnancy_education', state: 'demo_approved',
    en: ['Ask before taking medicine', 'Before you take any medicine or herbal remedy during pregnancy, ask a health worker whether it is safe for you.'],
    sw: ['Uliza kabla ya kutumia dawa', 'Kabla ya kutumia dawa yoyote, ikiwemo dawa za mitishamba, wakati wa ujauzito, muulize mhudumu wa afya kama ni salama kwako.'],
  },
  {
    key: 'birth_plan', category: 'pregnancy_education', state: 'demo_approved',
    en: ['Plan ahead for the birth', 'Plan early for the birth: choose the health facility, arrange transport and decide who will go with you. Talk about your plan at your next clinic visit.'],
    sw: ['Panga mapema kujifungua', 'Panga mapema kuhusu kujifungua: chagua kituo cha afya, andaa usafiri na amua nani atakusindikiza. Zungumzia mpango wako katika miadi yako ijayo ya kliniki.'],
  },
  {
    key: 'rest_and_support', category: 'maternal_wellbeing', state: 'demo_approved',
    en: ['Rest and support', 'Rest when you can and let your family help with heavy work. If you often feel sad or worried, talk to someone you trust and tell your health worker.'],
    sw: ['Mapumziko na msaada', 'Pumzika unapoweza na uombe familia ikusaidie kazi nzito. Ukiwa na huzuni au wasiwasi mara kwa mara, zungumza na mtu unayemwamini na umweleze mhudumu wa afya.'],
  },
  {
    key: 'food_and_water', category: 'maternal_wellbeing', state: 'demo_approved',
    en: ['Food and water', 'Eat different kinds of food each day and drink clean, safe water. Ask your health worker which advice suits you.'],
    sw: ['Chakula na maji', 'Kula vyakula vya aina mbalimbali kila siku na unywe maji safi na salama. Muulize mhudumu wa afya ushauri unaokufaa.'],
  },
  {
    key: 'warning_signs', category: 'warning_signs', state: 'demo_approved',
    en: ['When to go to a facility at once', 'Go to a health facility at once if you have: bleeding, severe headache or blurred vision, strong belly pain, fever, fits, a swollen face or hands, or if your baby moves less than usual.'],
    sw: ['Wakati wa kwenda kituoni mara moja', 'Nenda kituo cha afya mara moja ukiwa na: kutokwa na damu, maumivu makali ya kichwa au kuona ukungu, maumivu makali ya tumbo, homa, degedege, uvimbe usoni au mikononi, au mtoto akipunguza kucheza tumboni.'],
  },
  {
    key: 'where_to_go', category: 'referral_information', state: 'demo_approved',
    en: ['Where to go', 'Do not wait for an SMS. Call {facility_name} on {facility_phone} or go to the nearest health facility. Carry your clinic booklet and go with someone you trust.'],
    sw: ['Mahali pa kwenda', 'Usisubiri SMS. Piga simu {facility_name} kwa {facility_phone} au nenda kituo cha afya kilicho karibu. Beba kitabu chako cha kliniki na uende na mtu unayemwamini.'],
  },
  {
    key: 'facility_details', category: 'facility_information', state: 'demo_approved',
    en: ['Facility details', '{facility_name}, {facility_location}. Phone: {facility_phone}. Open: {facility_hours}.'],
    sw: ['Taarifa za kituo', '{facility_name}, {facility_location}. Simu: {facility_phone}. Saa za kazi: {facility_hours}.'],
  },
  {
    key: 'visit_reminder', category: 'appointment_reminder', state: 'demo_approved',
    en: ['Visit reminder', 'AfyaTech reminder: you have a clinic visit on {appointment_date} at {appointment_time} at {facility_name}. Reply 1 for details or STOP to unsubscribe.'],
    sw: ['Kikumbusho cha miadi', 'Kikumbusho cha AfyaTech: una miadi {appointment_date}, {appointment_time}, {facility_name}. Jibu 1 kwa maelezo au ACHA kusitisha.'],
  },
  {
    key: 'going_with_a_partner', category: 'antenatal_care', state: 'pending_review',
    en: ['Go together', 'Your partner or a family member is welcome at your clinic visits. Going together helps them support you and the baby.'],
    sw: ['Nendeni pamoja', 'Mwenzi wako au mtu wa familia anakaribishwa katika miadi yako ya kliniki. Kwenda pamoja humsaidia kukusaidia wewe na mtoto.'],
  },
  {
    key: 'after_the_birth', category: 'maternal_wellbeing', state: 'draft',
    en: ['Visits after the birth', 'Clinic visits after the birth matter for you and your baby. Ask your health worker when you should come back.'],
    sw: ['Miadi baada ya kujifungua', 'Miadi ya kliniki baada ya kujifungua ni muhimu kwako na kwa mtoto. Muulize mhudumu wa afya lini unapaswa kurudi.'],
  },
]
