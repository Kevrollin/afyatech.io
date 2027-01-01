import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'react-router'

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    useCallback((notify) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    }, [query]),
    () => window.matchMedia(query).matches,
  )
}

/** True on phones, where tables turn into lists. */
export const useCompact = () => useMediaQuery('(max-width: 767px)')

export function useDebounced<T>(value: T, delay = 300): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return settled
}

/**
 * Search text, filters, sorting and the page number of a list live in the address bar. So the back
 * button works, and a filtered list can be bookmarked.
 */
export function useListState<const K extends string>(defaults: Record<K, string>) {
  const [params, setParams] = useSearchParams()
  const values = Object.fromEntries(
    (Object.keys(defaults) as K[]).map((key) => [key, params.get(key) ?? defaults[key]]),
  ) as Record<K, string>
  const page = Math.max(1, Number(params.get('page')) || 1)

  const set = useCallback((changes: Partial<Record<K | 'page', string>>) => {
    setParams((current) => {
      const next = new URLSearchParams(current)
      // A new filter starts again at the first page.
      if (!('page' in changes)) next.delete('page')
      for (const [key, value] of Object.entries(changes) as [K | 'page', string][]) {
        if (!value || value === (defaults as Record<string, string>)[key] || (key === 'page' && value === '1')) next.delete(key)
        else next.set(key, value)
      }
      return next
    }, { replace: !('page' in changes) })
    // The defaults are a constant of each page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setParams])

  const filtered = (Object.keys(defaults) as K[]).some((key) => key !== 'sort' && values[key] !== defaults[key])
  const reset = useCallback(() => setParams({}, { replace: true }), [setParams])
  return { values, page, set, filtered, reset }
}

/** Keeps the chosen tab in sight when the row of tabs is wider than a phone. The row must be positioned. */
export function useChosenTab(chosen: string) {
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const tab = row.current?.querySelector<HTMLElement>('[aria-current="page"], [aria-pressed="true"]')
    if (row.current && tab) row.current.scrollLeft = tab.offsetLeft - (row.current.clientWidth - tab.offsetWidth) / 2
  }, [chosen])
  return row
}

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = `${title} | AfyaTech`
  }, [title])
}
