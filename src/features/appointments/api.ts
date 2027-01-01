import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { refreshed } from '@/lib/refresh'
import { cleanSearch } from '@/lib/search'
import { type Enums, supabase, type Tables } from '@/lib/supabase'

export const PAGE_SIZE = 20

export type AppointmentView = 'upcoming' | 'open' | 'past' | 'cancelled' | 'all'
export interface AppointmentFilters {
  view: string
  q: string
  type: string
  facility: string
  from: string
  to: string
}

const COLUMNS = `id, mother_id, facility_id, scheduled_at, type, status, notes, cancel_reason, reschedule_count,
  mother:mothers!inner(id, full_name, phone, consent_status, status), facility:facilities(name),
  reminders:scheduled_messages(id, status, scheduled_for, appointment_time, outcome_reason)`

export function useAppointments(filters: AppointmentFilters, page: number) {
  return useQuery({
    queryKey: ['appointments', 'list', filters, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const now = new Date().toISOString()
      let query = supabase.from('appointments').select(COLUMNS, { count: 'exact' })
        .order('scheduled_at', { ascending: filters.view === 'upcoming' || filters.view === 'open' }).order('id')
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
      if (filters.view === 'upcoming') query = query.eq('status', 'scheduled').gte('scheduled_at', now)
      if (filters.view === 'open') query = query.eq('status', 'scheduled').lt('scheduled_at', now)
      if (filters.view === 'past') query = query.in('status', ['completed', 'missed'])
      if (filters.view === 'cancelled') query = query.eq('status', 'cancelled')
      if (filters.type) query = query.eq('type', filters.type as Enums['appointment_type'])
      if (filters.facility) query = query.eq('facility_id', filters.facility)
      if (filters.from) query = query.gte('scheduled_at', `${filters.from}T00:00:00+03:00`)
      if (filters.to) query = query.lte('scheduled_at', `${filters.to}T23:59:59+03:00`)
      const name = cleanSearch(filters.q)
      if (name) query = query.ilike('mother.full_name', `%${name}%`)
      const { data, error, count } = await query
      if (error) throw error
      return { rows: data, total: count ?? 0 }
    },
  })
}
export type AppointmentRow = NonNullable<ReturnType<typeof useAppointments>['data']>['rows'][number]

/** What the dialogs need to know. Rows of the list and of the page of a mother both fit. */
export type EditableAppointment = Pick<AppointmentRow, 'id' | 'mother_id' | 'facility_id' | 'scheduled_at' | 'type' | 'status' | 'notes'>
export type Reminder = AppointmentRow['reminders'][number]

/** How many appointments are over but still wait for an outcome. */
export function useOpenCount() {
  return useQuery({
    queryKey: ['appointments', 'open-count'],
    queryFn: async () => {
      const { count, error } = await supabase.from('appointments').select('id', { count: 'exact', head: true })
        .eq('status', 'scheduled').lt('scheduled_at', new Date().toISOString())
      if (error) throw error
      return count ?? 0
    },
  })
}

export function useSaveAppointment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: Tables['appointments']['Update'] } | { id?: undefined; values: Tables['appointments']['Insert'] }) => {
      const { error } = id !== undefined
        ? await supabase.from('appointments').update(values).eq('id', id).select('id').single()
        : await supabase.from('appointments').insert(values as Tables['appointments']['Insert'])
      if (error) throw error
    },
    onSuccess: () => refreshed(queryClient, 'appointments', 'reminders', 'mothers', 'overview'),
  })
}
