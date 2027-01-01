import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { refreshed } from '@/lib/refresh'
import { supabase, type Tables } from '@/lib/supabase'

export const facilitiesQuery = queryOptions({
  queryKey: ['facilities'],
  queryFn: async () => {
    const { data, error } = await supabase.from('facilities').select('*').order('name')
    if (error) throw error
    return data
  },
  staleTime: 60_000,
})
export type FacilityRow = Tables['facilities']['Row']

export const useFacilities = () => useQuery(facilitiesQuery)

/** Active facilities as choices for a select field. */
export function useFacilityChoices() {
  const { data = [] } = useFacilities()
  return data.filter((facility) => facility.status === 'active').map((facility) => ({ value: facility.id, label: facility.name }))
}

export function useSaveFacility() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: Tables['facilities']['Insert'] }) => {
      const { error } = id
        ? await supabase.from('facilities').update(values).eq('id', id).select('id').single()
        : await supabase.from('facilities').insert(values)
      if (error) throw error
    },
    onSuccess: () => refreshed(queryClient, 'facilities'),
  })
}
