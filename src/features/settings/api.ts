import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { refreshed } from '@/lib/refresh'
import { invoke, supabase, type Tables } from '@/lib/supabase'

export const settingsQuery = queryOptions({
  queryKey: ['settings'],
  queryFn: async () => {
    const { data, error } = await supabase.from('system_settings').select('*').single()
    if (error) throw error
    return data
  },
  staleTime: 5 * 60_000,
})
export const useSettings = () => useQuery(settingsQuery)

export function useSaveSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (changes: Tables['system_settings']['Update']) => {
      const { data, error } = await supabase.from('system_settings').update(changes).eq('id', true).select('*').single()
      if (error) throw error
      return data
    },
    onSuccess: (data) => {
      queryClient.setQueryData(settingsQuery.queryKey, data)
      // New reminder times change the plan of every coming appointment.
      return refreshed(queryClient, 'reminders', 'appointments')
    },
  })
}

export interface SystemStatus {
  outboundProvider: 'simulator' | 'africastalking'
  africasTalking: { configured: boolean; environment: 'sandbox' | 'live' | null; senderIdSet: boolean; webhookTokenSet: boolean }
  cronSecretSet: boolean
}
export interface SchedulerStatus {
  scheduled: boolean
  active?: boolean
  schedule?: string
  last_run_at?: string | null
  last_run_status?: string | null
  last_run_message?: string | null
  secrets_ready?: boolean
}

export const useSystemStatus = () => useQuery({
  queryKey: ['system-status'], queryFn: () => invoke<SystemStatus>('system-status', { action: 'status' }), staleTime: 60_000,
})
export const useSchedulerStatus = () => useQuery({
  queryKey: ['scheduler-status'],
  queryFn: async () => {
    const { data, error } = await supabase.rpc('scheduler_status')
    if (error) throw error
    return data as unknown as SchedulerStatus
  },
  refetchInterval: 60_000,
})
export const useTestConnection = () => useMutation({
  mutationFn: () => invoke<{ ok: boolean; message: string }>('system-status', { action: 'test-connection' }),
})

/** Staff accounts: everybody for an administrator, colleagues for a health worker. */
export const useStaff = (enabled = true) => useQuery({
  queryKey: ['staff'],
  enabled,
  queryFn: async () => {
    const { data, error } = await supabase.from('profiles')
      .select('id, full_name, email, role, status, facility_id, must_change_password, created_at, facility:facilities!profiles_facility_id_fkey(name)').order('full_name')
    if (error) throw error
    return data
  },
})
export type StaffRow = NonNullable<ReturnType<typeof useStaff>['data']>[number]
