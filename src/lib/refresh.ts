import type { QueryClient } from '@tanstack/react-query'

const PATIENCE = 2_000

/**
 * Loads lists again after a change, by the first part of their query keys. Forms wait for this, so they
 * close when the page behind them is up to date and nobody continues with old values. They do not wait
 * for long, because the change itself is already saved.
 */
export const refreshed = (queryClient: QueryClient, ...roots: string[]): Promise<unknown> => Promise.race([
  Promise.all(roots.map((root) => queryClient.invalidateQueries({ queryKey: [root] }))),
  new Promise((resolve) => setTimeout(resolve, PATIENCE)),
])
