import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { refreshed } from '@/lib/refresh'
import { cleanSearch, phonePattern } from '@/lib/search'
import { type Enums, invoke, supabase } from '@/lib/supabase'

export const PAGE_SIZE = 25

/** What counts as sent, here and in every figure. Blocked and failed messages do not. */
const WENT_OUT: Enums['message_status'][] = ['submitted', 'sent', 'delivered', 'simulated']

export interface MessageFilters {
  view: string
  q: string
  status: string
  kind: string
  from: string
  to: string
}

export function useMessages(filters: MessageFilters, page: number) {
  return useQuery({
    queryKey: ['messages', 'list', filters, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase.from('message_logs')
        .select('id, direction, kind, provider, status, phone, body, body_erased_at, command, error_message, created_at, mother:mothers(id, full_name)', { count: 'exact' })
        .order('created_at', { ascending: false }).order('id')
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
      if (filters.view === 'inbox') query = query.eq('direction', 'inbound')
      if (filters.view === 'sent') query = query.in('status', WENT_OUT)
      if (filters.view === 'problems') query = query.in('status', ['failed', 'unknown', 'blocked'])
      if (filters.status) query = query.eq('status', filters.status as Enums['message_status'])
      if (filters.kind) query = query.eq('kind', filters.kind as Enums['message_kind'])
      if (filters.from) query = query.gte('created_at', `${filters.from}T00:00:00+03:00`)
      if (filters.to) query = query.lte('created_at', `${filters.to}T23:59:59+03:00`)
      const phone = phonePattern(filters.q)
      const name = cleanSearch(filters.q)
      if (phone) query = query.ilike('phone', `%${phone}%`)
      // A name is looked up in the linked record. Messages without a matching record drop out.
      else if (name) query = query.ilike('mother.full_name', `%${name}%`).not('mother', 'is', null)
      const { data, error, count } = await query
      if (error) throw error
      return { rows: data, total: count ?? 0 }
    },
  })
}
export type MessageRow = NonNullable<ReturnType<typeof useMessages>['data']>['rows'][number]

export function useMessage(id: string) {
  return useQuery({
    queryKey: ['messages', 'detail', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('message_logs')
        .select('*, mother:mothers(id, full_name), template:message_templates(key, title), staff:profiles(full_name)').eq('id', id).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** The latest messages of one mother or one phone number, oldest first, as a conversation reads. */
export function useConversation(by: 'mother_id' | 'phone', value: string | null | undefined, limit = 40) {
  return useQuery({
    queryKey: ['messages', 'conversation', by, value, limit],
    enabled: Boolean(value),
    queryFn: async () => {
      const { data, error } = await supabase.from('message_logs')
        .select('id, direction, kind, provider, status, body, body_erased_at, command, error_message, created_at')
        .eq(by, value!).order('created_at', { ascending: false }).limit(limit)
      if (error) throw error
      return data.reverse()
    },
  })
}
export type ConversationMessage = NonNullable<ReturnType<typeof useConversation>['data']>[number]

export function useSimulateSms() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { phone: string; text: string }) => invoke<{ command: string }>('sms-simulator', input),
    // Also after a failure: without an answer from the server, the message may still have arrived.
    onSettled: () => refreshed(queryClient, 'messages', 'mothers', 'reminders', 'overview'),
  })
}

export function useSendTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { motherId: string; templateId: string }) => invoke<{ status: Enums['message_status']; error: string | null }>('send-message', input),
    // Also after a refusal: a message blocked by consent is on record too.
    onSettled: () => refreshed(queryClient, 'messages', 'overview'),
  })
}
