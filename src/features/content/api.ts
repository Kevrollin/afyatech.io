import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { refreshed } from '@/lib/refresh'
import type { Enums, Row, Tables } from '@/lib/supabase'
import { supabase } from '@/lib/supabase'

export type Template = Row<'message_templates'> & { reviewer: { full_name: string } | null }
/** One piece of content in its languages. */
export interface ContentItem {
  key: string
  category: Enums['content_category']
  title: string
  versions: Partial<Record<Enums['language_code'], Template>>
}

const COLUMNS = '*, reviewer:profiles!message_templates_reviewed_by_fkey(full_name)'

export function useContent() {
  return useQuery({
    queryKey: ['content'],
    queryFn: async (): Promise<ContentItem[]> => {
      const { data, error } = await supabase.from('message_templates').select(COLUMNS).order('category').order('sort_order').order('key').order('language')
      if (error) throw error
      const items = new Map<string, ContentItem>()
      for (const template of data) {
        const item = items.get(template.key) ?? { key: template.key, category: template.category, title: template.title, versions: {} }
        item.versions[template.language] = template
        items.set(template.key, item)
      }
      return [...items.values()]
    },
  })
}

export function useSaveTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, values }: { id: string; values: Tables['message_templates']['Update'] } | { id?: undefined; values: Tables['message_templates']['Insert'][] }) => {
      const { error } = id !== undefined
        ? await supabase.from('message_templates').update(values).eq('id', id).select('id').single()
        : await supabase.from('message_templates').insert(values as Tables['message_templates']['Insert'][])
      if (error) throw error
    },
    onSuccess: () => refreshed(queryClient, 'content'),
  })
}
