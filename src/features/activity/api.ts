import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export const PAGE_SIZE = 30
const COLUMNS = 'id, actor_name, actor_role, action, entity, entity_id, mother_id, changed_fields, details, created_at, mother:mothers(id, full_name), facility:facilities(name)'

export function useActivity({ entity = '', facility = '', page = 1, pageSize = PAGE_SIZE }: { entity?: string; facility?: string; page?: number; pageSize?: number }) {
  return useQuery({
    // "overview" makes it follow the live updates of the start page.
    queryKey: ['overview', 'activity', entity, facility, page, pageSize],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase.from('audit_logs').select(COLUMNS, { count: pageSize === PAGE_SIZE ? 'exact' : undefined })
        .order('created_at', { ascending: false }).order('id', { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1)
      if (entity) query = query.eq('entity', entity)
      if (facility) query = query.eq('facility_id', facility)
      const { data, error, count } = await query
      if (error) throw error
      return { rows: data, total: count ?? 0 }
    },
  })
}
export type Activity = NonNullable<ReturnType<typeof useActivity>['data']>['rows'][number]
