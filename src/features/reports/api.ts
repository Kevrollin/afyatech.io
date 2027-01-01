import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { type Enums, supabase } from '@/lib/supabase'

type Counts<K extends string> = Partial<Record<K, number>>

export interface Report {
  mothers_total: number
  mothers_registered: number
  registrations_by_day: { day: string; count: number }[]
  messages_by_day: { day: string; inbound: number; outbound: number }[]
  appointments_by_status: Counts<Enums['appointment_status']>
  appointments_by_type: Counts<Enums['appointment_type']>
  outbound_by_status: Counts<Enums['message_status']>
  commands: Counts<string>
  message_languages: Counts<Enums['language_code']>
  mothers_by_language: Counts<Enums['language_code']>
  mothers_by_consent: Counts<Enums['consent_status']>
  consent_events: Counts<Enums['consent_event_type']>
}

export function useReport(from: string, to: string, facilityId: string) {
  return useQuery({
    queryKey: ['reports', from, to, facilityId],
    enabled: Boolean(from && to),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('report_summary', { p_from: from, p_to: to, p_facility_id: facilityId || undefined })
      if (error) throw error
      return data as unknown as Report
    },
  })
}
