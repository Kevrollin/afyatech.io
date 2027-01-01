import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { RunSummary } from '@shared/reminders.ts'
import { refreshed } from '@/lib/refresh'
import { cleanSearch } from '@/lib/search'
import { type Enums, invoke, supabase } from '@/lib/supabase'

export const PAGE_SIZE = 20

export function useReminders(filters: { status: string; q: string; from: string; to: string }, page: number) {
  return useQuery({
    queryKey: ['reminders', 'list', filters, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase.from('scheduled_messages')
        .select(`id, status, sequence, scheduled_for, appointment_time, attempts, processed_at, outcome_reason, message_id,
          mother:mothers!inner(id, full_name, consent_status), appointment:appointments(type, facility:facilities(name))`, { count: 'exact' })
        .order('scheduled_for', { ascending: filters.status === 'pending' }).order('id')
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
      if (filters.status !== 'all') query = query.eq('status', filters.status as Enums['reminder_status'])
      if (filters.from) query = query.gte('scheduled_for', `${filters.from}T00:00:00+03:00`)
      if (filters.to) query = query.lte('scheduled_for', `${filters.to}T23:59:59+03:00`)
      const name = cleanSearch(filters.q)
      if (name) query = query.ilike('mother.full_name', `%${name}%`)
      const { data, error, count } = await query
      if (error) throw error
      return { rows: data, total: count ?? 0 }
    },
  })
}
export type ReminderRow = NonNullable<ReturnType<typeof useReminders>['data']>['rows'][number]

export function useReminderRuns() {
  return useQuery({
    queryKey: ['reminders', 'runs'],
    queryFn: async () => {
      // The scheduler runs every five minutes, and most runs find nothing. Those are left out.
      const { data, error } = await supabase.from('reminder_runs').select('*, staff:profiles(full_name)')
        .or('claimed.gt.0,trigger.eq.manual,error.not.is.null').order('started_at', { ascending: false }).limit(8)
      if (error) throw error
      return data
    },
  })
}

/** Runs the scheduler by hand, or sends one reminder early. */
export function useRunReminders() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (reminderId?: string) => invoke<RunSummary & { provider: Enums['sms_provider'] }>('process-reminders', reminderId ? { reminderId } : {}, 60_000),
    onSettled: () => refreshed(queryClient, 'reminders', 'appointments', 'messages', 'mothers', 'overview'),
  })
}
