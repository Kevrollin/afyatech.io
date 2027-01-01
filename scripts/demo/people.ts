import type { Database } from '../../supabase/functions/_shared/database.types.ts'

type Enums = Database['public']['Enums']

// Everybody and everything in this file is invented.

export const facilities = [
  {
    id: 'de300000-0000-4000-8000-000000000001', name: 'Kisima Demo Health Centre', county: 'Demo County',
    location: 'Kisima Town, next to the market', phone: '+254700000901',
    opening_hours: 'Mon-Fri 8:00 AM - 5:00 PM', opening_hours_sw: 'Jumatatu-Ijumaa 8:00 AM - 5:00 PM',
    sms_note_en: 'The maternity ward is open day and night.', sms_note_sw: 'Wodi ya wazazi iko wazi usiku na mchana.',
  },
  {
    id: 'de300000-0000-4000-8000-000000000002', name: 'Mto Demo Dispensary', county: 'Demo County',
    location: 'Mto Village, near the bridge', phone: '+254700000902',
    opening_hours: 'Mon-Sat 8:00 AM - 4:00 PM', opening_hours_sw: 'Jumatatu-Jumamosi 8:00 AM - 4:00 PM',
    sms_note_en: null, sms_note_sw: null,
  },
]

export const staff: { email: string; name: string; role: Enums['app_role']; facility: number | null }[] = [
  { email: 'admin@afyatech.example', name: 'Faith Chebet', role: 'admin', facility: null },
  { email: 'nurse.kisima@afyatech.example', name: 'Mercy Atieno', role: 'health_worker', facility: 0 },
  { email: 'nurse.mto@afyatech.example', name: 'Peter Mwangi', role: 'health_worker', facility: 1 },
  { email: 'reviewer@afyatech.example', name: 'Halima Yusuf', role: 'content_reviewer', facility: null },
]

export interface DemoMother {
  name: string
  language: Enums['language_code']
  facility: number
  /** Days since registration. */
  registered: number
  consent: 'yes' | 'no' | 'not asked'
  /** Completed weeks of pregnancy today. */
  weeks: number
  basis?: Enums['due_date_basis']
  /** Days from today and time. Negative days are in the past and need an outcome. */
  visits: [day: number, time: string, type: Enums['appointment_type'], outcome?: 'completed' | 'missed'][]
  /** Days ago and the messages she sent then. */
  texts?: [daysAgo: number, time: string, ...messages: string[]][]
}

/** The phone number of the first mother is +254700000101, of the second +254700000102, and so on. */
export const mothers: DemoMother[] = [
  { name: 'Akinyi Odhiambo', language: 'sw', facility: 0, registered: 26, consent: 'yes', weeks: 24, visits: [[-12, '09:00', 'antenatal_visit', 'completed'], [1, '09:00', 'antenatal_visit']], texts: [[25, '10:12', 'ORODHA', '1'], [13, '18:40', '1'], [3, '07:55', '2', '2']] },
  { name: 'Njeri Kariuki', language: 'en', facility: 0, registered: 25, consent: 'yes', weeks: 31, visits: [[-6, '10:30', 'antenatal_visit', 'completed'], [8, '10:30', 'antenatal_visit']], texts: [[24, '12:05', 'MENU', '4'], [7, '19:20', '1'], [2, '20:15', '3']] },
  { name: 'Zawadi Mutua', language: 'sw', facility: 0, registered: 24, consent: 'yes', weeks: 18, visits: [[-9, '11:00', 'laboratory', 'completed'], [2, '08:30', 'antenatal_visit']], texts: [[20, '09:30', 'MSAADA', 'ORODHA', '2'], [1, '16:02', '1']] },
  { name: 'Chebet Koech', language: 'en', facility: 0, registered: 22, consent: 'yes', weeks: 36, visits: [[-5, '09:30', 'antenatal_visit', 'missed'], [3, '09:30', 'antenatal_visit']], texts: [[21, '13:44', 'menu', '1'], [4, '08:10', 'I could not come yesterday', '4']] },
  { name: 'Halima Abdi', language: 'sw', facility: 0, registered: 21, consent: 'yes', weeks: 12, visits: [[5, '14:00', 'ultrasound']], texts: [[19, '17:25', 'ORODHA', '3'], [6, '11:11', '2']] },
  { name: 'Moraa Nyaboke', language: 'en', facility: 0, registered: 19, consent: 'yes', weeks: 27, visits: [[-3, '15:00', 'antenatal_visit', 'completed'], [14, '15:00', 'antenatal_visit']], texts: [[18, '10:00', 'MENU'], [9, '21:05', '2', '2', '2']] },
  { name: 'Wambui Ndungu', language: 'en', facility: 0, registered: 18, consent: 'yes', weeks: 22, visits: [[-10, '09:00', 'antenatal_visit', 'completed'], [6, '09:00', 'laboratory']], texts: [[16, '14:30', 'HELP', '1'], [8, '12:45', 'STOP']] },
  { name: 'Naliaka Wekesa', language: 'sw', facility: 0, registered: 16, consent: 'yes', weeks: 33, visits: [[7, '10:00', 'antenatal_visit']], texts: [[15, '08:20', 'ORODHA', '4'], [5, '18:18', '1', '3']] },
  { name: 'Kanini Musyoka', language: 'sw', facility: 0, registered: 14, consent: 'yes', weeks: 16, visits: [[-2, '11:30', 'antenatal_visit', 'completed'], [21, '11:30', 'antenatal_visit']], texts: [[12, '15:50', 'ORODHA', '2']] },
  { name: 'Fatuma Omar', language: 'sw', facility: 0, registered: 12, consent: 'yes', weeks: 29, visits: [[4, '08:00', 'antenatal_visit']], texts: [[11, '09:05', 'ACHA'], [7, '10:40', 'ANZA', 'NDIO', 'ORODHA']] },
  { name: 'Cherono Rotich', language: 'en', facility: 0, registered: 9, consent: 'yes', weeks: 38, basis: 'ultrasound', visits: [[1, '11:00', 'antenatal_visit']], texts: [[8, '07:30', 'MENU', '3', '1']] },
  { name: 'Adhiambo Ouma', language: 'en', facility: 0, registered: 6, consent: 'not asked', weeks: 9, visits: [[9, '13:00', 'antenatal_visit']] },
  { name: 'Mwende Kilonzo', language: 'sw', facility: 0, registered: 4, consent: 'yes', weeks: 20, basis: 'facility_record', visits: [[10, '09:30', 'vaccination']], texts: [[3, '12:12', 'ORODHA', '1']] },
  { name: 'Nyokabi Gitau', language: 'en', facility: 0, registered: 2, consent: 'no', weeks: 14, visits: [[12, '10:00', 'antenatal_visit']] },
  { name: 'Nekesa Barasa', language: 'sw', facility: 1, registered: 23, consent: 'yes', weeks: 26, visits: [[-8, '09:00', 'antenatal_visit', 'completed'], [2, '10:00', 'antenatal_visit']], texts: [[22, '11:30', 'ORODHA', '2'], [2, '09:14', '1']] },
  { name: 'Jepkosgei Kiptoo', language: 'en', facility: 1, registered: 17, consent: 'yes', weeks: 34, visits: [[-4, '14:30', 'antenatal_visit', 'missed'], [5, '14:30', 'antenatal_visit']], texts: [[17, '16:48', 'MENU', '4'], [3, '13:27', '1']] },
  { name: 'Auma Okello', language: 'en', facility: 1, registered: 13, consent: 'yes', weeks: 19, visits: [[11, '09:00', 'ultrasound']], texts: [[10, '20:02', 'MENU', '2']] },
  { name: 'Rehema Juma', language: 'sw', facility: 1, registered: 8, consent: 'yes', weeks: 30, visits: [[3, '12:00', 'antenatal_visit']], texts: [[6, '08:44', 'ORODHA', '3']] },
  { name: 'Wairimu Maina', language: 'en', facility: 1, registered: 5, consent: 'yes', weeks: 11, visits: [[13, '11:00', 'laboratory']], texts: [[4, '17:09', 'MENU', '1', '2']] },
  { name: 'Kerubo Omondi', language: 'sw', facility: 1, registered: 1, consent: 'yes', weeks: 23, visits: [[7, '08:30', 'antenatal_visit']] },
]
