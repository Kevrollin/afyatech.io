import type { Facility } from '@shared/domain.ts'
import type { FacilityRow } from './api'

/** A facility in the form that the SMS code of the backend works with. */
export const toSmsFacility = (row: Pick<FacilityRow, 'name' | 'location' | 'phone' | 'opening_hours' | 'opening_hours_sw' | 'sms_note_en' | 'sms_note_sw'>): Facility => ({
  name: row.name, location: row.location, phone: row.phone, openingHours: row.opening_hours, openingHoursSw: row.opening_hours_sw,
  noteEn: row.sms_note_en, noteSw: row.sms_note_sw,
})
