import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { refreshed } from '@/lib/refresh'
import { cleanSearch, phonePattern } from '@/lib/search'
import { type Enums, supabase, type Tables } from '@/lib/supabase'

export const PAGE_SIZE = 20

export interface MotherFilters {
  q: string
  consent: string
  status: string
  language: string
  facility: string
  sort: string
}

const SORT_COLUMNS: Record<string, string> = { name: 'full_name', registered: 'created_at' }

export function useMothers(filters: MotherFilters, page: number) {
  return useQuery({
    queryKey: ['mothers', 'list', filters, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const descending = filters.sort.startsWith('-')
      let query = supabase.from('mothers')
        .select(`id, full_name, phone, preferred_language, consent_status, status, created_at, facility:facilities(name),
          pregnancies(due_date), appointments(id, scheduled_at)`, { count: 'exact' })
        // These two only limit what is shown next to each mother.
        .eq('pregnancies.status', 'active')
        .eq('appointments.status', 'scheduled').gte('appointments.scheduled_at', new Date().toISOString())
        .order('scheduled_at', { referencedTable: 'appointments' }).limit(1, { referencedTable: 'appointments' })
        .order(SORT_COLUMNS[filters.sort.replace('-', '')] ?? 'created_at', { ascending: !descending }).order('id')
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
      const phone = phonePattern(filters.q)
      const name = cleanSearch(filters.q)
      if (phone) query = query.ilike('phone', `%${phone}%`)
      else if (name) query = query.ilike('full_name', `%${name}%`)
      if (filters.consent) query = query.eq('consent_status', filters.consent as Enums['consent_status'])
      if (filters.status !== 'all') query = query.eq('status', filters.status as Enums['record_status'])
      if (filters.language) query = query.eq('preferred_language', filters.language as Enums['language_code'])
      if (filters.facility) query = query.eq('facility_id', filters.facility)
      const { data, error, count } = await query
      if (error) throw error
      return { rows: data, total: count ?? 0 }
    },
  })
}
export type MotherListRow = NonNullable<ReturnType<typeof useMothers>['data']>['rows'][number]

export function useMother(id: string) {
  return useQuery({
    queryKey: ['mothers', 'detail', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('mothers')
        .select(`*, facility:facilities(name),
          pregnancies(*),
          appointments(id, mother_id, facility_id, scheduled_at, type, status, notes, cancel_reason, reschedule_count, facility:facilities(name),
            reminders:scheduled_messages(id, status, scheduled_for, appointment_time, outcome_reason)),
          consent_events(id, event_type, channel, note, created_at, staff:profiles(full_name))`)
        .eq('id', id)
        .order('created_at', { referencedTable: 'pregnancies', ascending: false })
        .order('scheduled_at', { referencedTable: 'appointments', ascending: false })
        .order('created_at', { referencedTable: 'consent_events', ascending: false })
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}
export type MotherDetail = NonNullable<ReturnType<typeof useMother>['data']>

const CHOICE = 'id, full_name, phone, preferred_language, consent_status, facility_id, facility:facilities(name)'

/** One mother in the short form that MotherPicker works with. Null when she is not found. */
export function useMotherChoice(id: string | null) {
  return useQuery({
    queryKey: ['mothers', 'choice', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await supabase.from('mothers').select(CHOICE).eq('id', id!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** A short list for the search field in forms. Active records only. */
export function useMotherSearch(text: string, enabled: boolean) {
  return useQuery({
    queryKey: ['mothers', 'search', text],
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase.from('mothers').select(CHOICE)
        .eq('status', 'active').order('full_name').limit(8)
      const phone = phonePattern(text)
      const name = cleanSearch(text)
      if (phone) query = query.ilike('phone', `%${phone}%`)
      else if (name) query = query.ilike('full_name', `%${name}%`)
      const { data, error } = await query
      if (error) throw error
      return data
    },
  })
}
export type MotherChoice = NonNullable<ReturnType<typeof useMotherSearch>['data']>[number]

export interface Registration {
  fullName: string
  phone: string
  language: Enums['language_code']
  facilityId: string
  consent: boolean | null
  consentNote: string
  pregnancy: { basis: Enums['due_date_basis']; date: string } | null
}

export function useRegisterMother() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (form: Registration) => {
      const { data, error } = await supabase.rpc('register_mother', {
        p_full_name: form.fullName, p_phone: form.phone, p_preferred_language: form.language, p_facility_id: form.facilityId,
        // The generated type does not know that "not asked yet" is sent as null.
        p_consent_given: form.consent as boolean, p_consent_note: form.consentNote || undefined,
        p_due_date_basis: form.pregnancy?.basis,
        p_lmp_date: form.pregnancy?.basis === 'lmp' ? form.pregnancy.date : undefined,
        p_due_date: form.pregnancy && form.pregnancy.basis !== 'lmp' ? form.pregnancy.date : undefined,
      })
      if (error) throw error
      return data
    },
    onSuccess: () => refreshed(queryClient, 'mothers', 'pregnancies', 'overview'),
  })
}

/** All changes on the page of one mother go through here, so that the page reloads after each. */
export function useMotherMutation<T>(run: (input: T) => PromiseLike<{ error: unknown }>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: T) => {
      const { error } = await run(input)
      if (error) throw error
    },
    onSuccess: () => refreshed(queryClient, 'mothers', 'pregnancies', 'appointments', 'reminders', 'overview'),
  })
}

export const updateMother = ({ id, ...values }: { id: string } & Tables['mothers']['Update']) =>
  supabase.from('mothers').update(values).eq('id', id).select('id').single()
export const addPregnancy = (values: Tables['pregnancies']['Insert']) => supabase.from('pregnancies').insert(values)
/** Send only what changes. Anything else could undo what a colleague has corrected in the meantime. */
export const updatePregnancy = ({ id, ...changes }: { id: string } & Tables['pregnancies']['Update']) => supabase.from('pregnancies').update(changes).eq('id', id).select('id').single()
export const recordConsent = (event: Tables['consent_events']['Insert']) => supabase.from('consent_events').insert(event)
