import { type DefaultOptions, notifyManager, QueryClient, useQueryClient } from '@tanstack/react-query'
import { useCallback, useSyncExternalStore } from 'react'

/**
 * A short interruption is bridged. Trying again does not help when access is refused or a request is
 * wrong, and after a server that does not answer, nobody should wait for the time limit once more.
 */
export function worthAnotherTry(failures: number, error: unknown): boolean {
  const { code = '', message = '' } = (error ?? {}) as { code?: string; message?: string }
  return failures < 2 && !/^(42|22|23|PGRST|TIMEOUT)/.test(code) && !/abort/i.test(message)
}

const defaults: DefaultOptions = {
  queries: {
    staleTime: 15_000,
    // By default, the library waits without a word while the computer is offline. People should be told.
    networkMode: 'always',
    refetchOnReconnect: true,
    retry: worthAnotherTry,
  },
  mutations: { networkMode: 'always' },
}

export const createQueryClient = (queries: DefaultOptions['queries'] = {}) =>
  new QueryClient({ defaultOptions: { ...defaults, queries: { ...defaults.queries, ...queries } } })

/**
 * Whether the latest refresh of something on the screen has failed. The page then keeps what it knows,
 * together with everything that somebody is typing, and the frame says that it may be out of date.
 */
export function useOutdated(): boolean {
  const cache = useQueryClient().getQueryCache()
  const subscribe = useCallback((notify: () => void) => cache.subscribe(notifyManager.batchCalls(notify)), [cache])
  return useSyncExternalStore(subscribe, () =>
    cache.findAll({ type: 'active' }).some(({ state }) => state.status === 'error' && state.data !== undefined))
}
