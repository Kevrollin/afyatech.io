import { act, screen } from '@testing-library/react'
import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLiveUpdates } from '@/lib/live'
import { channels, removed } from './fake-supabase'
import { show } from './render'

const Page = () => <p>{useLiveUpdates()}</p>
/** The channel opens, and a moment later the server says that it also watches the database. */
const connect = () => act(() => {
  channels[0]!.status('SUBSCRIBED')
  channels[0]!.system({ extension: 'postgres_changes', status: 'ok' })
  vi.advanceTimersByTime(500)
})

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

it('several changes at the same moment refresh each list once', () => {
  const refresh = vi.spyOn(QueryClient.prototype, 'invalidateQueries').mockResolvedValue()
  show(<Page />)
  const [channel] = channels
  expect(Object.keys(channel!.tables)).toEqual(['mothers', 'appointments', 'message_logs', 'scheduled_messages'])
  connect()
  refresh.mockClear()
  channel!.tables.message_logs!()
  channel!.tables.message_logs!()
  channel!.tables.mothers!()
  expect(refresh).not.toHaveBeenCalled()
  act(() => vi.advanceTimersByTime(500))
  const roots = refresh.mock.calls.map(([filter]) => filter?.queryKey?.[0])
  expect(roots).toContain('messages')
  expect(new Set(roots).size).toBe(roots.length)
})

it('counts as live only when the database is watched, and then loads what was missed until then', () => {
  const refresh = vi.spyOn(QueryClient.prototype, 'invalidateQueries').mockResolvedValue()
  show(<Page />)
  act(() => channels[0]!.status('SUBSCRIBED'))
  expect(screen.getByText('connecting')).toBeInTheDocument()
  expect(refresh).not.toHaveBeenCalled()

  connect()
  expect(screen.getByText('live')).toBeInTheDocument()
  const roots = refresh.mock.calls.map(([filter]) => filter?.queryKey?.[0])
  expect(roots).toEqual(expect.arrayContaining(['mothers', 'appointments', 'messages', 'reminders', 'overview']))
  expect(new Set(roots).size).toBe(roots.length)

  act(() => channels[0]!.system({ extension: 'postgres_changes', status: 'error' }))
  expect(screen.getByText('polling')).toBeInTheDocument()
})

it('without a live connection, everything is refreshed every 30 seconds', () => {
  const refresh = vi.spyOn(QueryClient.prototype, 'invalidateQueries').mockResolvedValue()
  show(<Page />)
  act(() => channels[0]!.status('CHANNEL_ERROR'))
  expect(screen.getByText('polling')).toBeInTheDocument()
  act(() => vi.advanceTimersByTime(61_000))
  expect(refresh).toHaveBeenCalledTimes(2)
  // Back again: what happened in between is loaded, and the timer stops.
  refresh.mockClear()
  connect()
  expect(refresh.mock.calls.length).toBeGreaterThan(3)
  refresh.mockClear()
  act(() => vi.advanceTimersByTime(120_000))
  expect(refresh).not.toHaveBeenCalled()
})

it('works at a plain http address, where browsers do not have crypto.randomUUID', () => {
  vi.spyOn(crypto, 'randomUUID').mockImplementation(() => { throw new TypeError('crypto.randomUUID is not a function') })
  show(<Page />)
  connect()
  expect(screen.getByText('live')).toBeInTheDocument()
})

it('the connection is closed with the page', () => {
  const { unmount } = show(<Page />)
  unmount()
  expect(removed).toEqual([channels[0]!.name])
})
