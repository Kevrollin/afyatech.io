import type { Database } from './database.types.ts'

type Enums = Database['public']['Enums']

export type Language = Enums['language_code']
export type AppRole = Enums['app_role']
export type ConsentStatus = Enums['consent_status']
export type ConsentEventType = Enums['consent_event_type']
export type ContentCategory = Enums['content_category']
export type MessageKind = Enums['message_kind']
export type MessageStatus = Enums['message_status']
export type ProviderName = Enums['sms_provider']
export type RecordStatus = Enums['record_status']
export type AppointmentStatus = Enums['appointment_status']

export interface Facility {
  name: string
  location: string | null
  phone: string | null
  openingHours: string | null
  openingHoursSw: string | null
  noteEn: string | null
  noteSw: string | null
}

export interface Settings {
  demoMode: boolean
  defaultLanguage: Language
  timezone: string
  maxSendAttempts: number
}

export interface Template {
  id: string
  key: string
  body: string
}
