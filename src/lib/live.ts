import type { RealtimeChannel } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { createContext, use, useEffect, useState } from 'react'
import { randomText } from './browser'
import { supabase } from './supabase'

/** Which lists and figures depend on which table. The names are the first part of the query keys. */
const DEPENDENTS = {
  mothers: ['mothers', 'pregnancies', 'overview', 'reports'],
  appointments: ['appointments', 'reminders', 'mothers', 'pregnancies', 'overview', 'reports'],
  message_logs: ['messages', 'mothers', 'overview', 'reports'],
  scheduled_messages: ['reminders', 'appointments', 'mothers', 'overview'],
} as const
const TABLES = Object.keys(DEPENDENTS) as (keyof typeof DEPENDENTS)[]

export type LiveStatus = 'connecting' | 'live' | 'polling'
const POLL_SECONDS = 30

/**
 * Keeps the screen up to date. Supabase Realtime tells which table changed, and the affected queries
 * are loaded again. Without a live connection everything is refreshed every 30 seconds instead.
 */
export function useLiveUpdates(): LiveStatus {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<LiveStatus>('connecting')

  useEffect(() => {
    const changed = new Set<string>()
    let flush: ReturnType<typeof setTimeout> | undefined
    // One incoming SMS causes several changes. They are collected and handled together.
    const note = (table: keyof typeof DEPENDENTS) => {
      DEPENDENTS[table].forEach((root) => changed.add(root))
      flush ??= setTimeout(() => {
        for (const root of changed) void queryClient.invalidateQueries({ queryKey: [root] })
        changed.clear()
        flush = undefined
      }, 400)
    }

    // A name of its own for each connection, and no reaction to events that arrive after the end.
    // Otherwise the late "closed" of an old connection would be taken for the state of the new one.
    let ended = false
    let channel: RealtimeChannel = supabase.channel(`dashboard-${randomText(12)}`)
    for (const table of TABLES) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => note(table))
    }
    // The channel opens first. Only a moment later does the server also watch the database, and it says
    // so. What happened before that was not reported, so everything counts as changed.
    channel = channel.on('system', {}, ({ extension, status: outcome }: { extension: string; status: string }) => {
      if (ended || extension !== 'postgres_changes') return
      setStatus(outcome === 'ok' ? 'live' : 'polling')
      if (outcome === 'ok') TABLES.forEach(note)
    })
    channel.subscribe((state) => {
      if (!ended && state !== 'SUBSCRIBED') setStatus('polling')
    })
    return () => {
      ended = true
      clearTimeout(flush)
      void supabase.removeChannel(channel)
    }
  }, [queryClient])

  useEffect(() => {
    if (status === 'live') return
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void queryClient.invalidateQueries({ refetchType: 'active' })
    }, POLL_SECONDS * 1000)
    return () => clearInterval(timer)
  }, [status, queryClient])

  return status
}

export const LiveContext = createContext<LiveStatus>('connecting')
export const useLiveStatus = () => use(LiveContext)
