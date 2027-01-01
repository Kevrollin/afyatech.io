import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export interface Summary {
  mothers: { total: number; active: number; opted_in: number }
  appointments: { upcoming: number; next_7_days: number; today: number; needs_outcome: number }
  /** The last 30 days. */
  messages: { received: number; sent: number; pending: number; failed: number }
  reminders_pending: number
}

export const useSummary = () => useQuery({
  queryKey: ['overview', 'summary'],
  queryFn: async () => {
    const { data, error } = await supabase.rpc('dashboard_summary')
    if (error) throw error
    return data as unknown as Summary
  },
})

/** Things that somebody should look at. */
export const useAttention = () => useQuery({
  queryKey: ['overview', 'attention'],
  queryFn: async () => {
    const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString()
    const [notAsked, problems, review] = await Promise.all([
      supabase.from('mothers').select('id', { count: 'exact', head: true }).eq('status', 'active').eq('consent_status', 'not_recorded'),
      supabase.from('message_logs').select('id', { count: 'exact', head: true }).in('status', ['failed', 'unknown']).gte('created_at', weekAgo),
      supabase.from('message_templates').select('id', { count: 'exact', head: true }).eq('review_status', 'pending_review'),
    ])
    const error = notAsked.error ?? problems.error ?? review.error
    if (error) throw error
    return { notAsked: notAsked.count ?? 0, problems: problems.count ?? 0, review: review.count ?? 0, weekAgo: weekAgo.slice(0, 10) }
  },
})
