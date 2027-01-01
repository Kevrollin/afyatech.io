import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { cleanSearch } from '@/lib/search'
import { type Enums, supabase } from '@/lib/supabase'

export const PAGE_SIZE = 20

export function usePregnancies(filters: { q: string; status: string; facility: string; sort: string }, page: number) {
  return useQuery({
    queryKey: ['pregnancies', filters, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase.from('pregnancies')
        .select('id, due_date, due_date_basis, lmp_date, status, ended_on, mother:mothers!inner(id, full_name, facility_id, status, facility:facilities(name))', { count: 'exact' })
        .order('due_date', { ascending: !filters.sort.startsWith('-') }).order('id')
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
      if (filters.status) query = query.eq('status', filters.status as Enums['pregnancy_status'])
      if (filters.facility) query = query.eq('mother.facility_id', filters.facility)
      const name = cleanSearch(filters.q)
      if (name) query = query.ilike('mother.full_name', `%${name}%`)
      const { data, error, count } = await query
      if (error) throw error
      return { rows: data, total: count ?? 0 }
    },
  })
}
export type PregnancyRow = NonNullable<ReturnType<typeof usePregnancies>['data']>['rows'][number]
