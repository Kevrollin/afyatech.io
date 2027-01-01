import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { type Profile, SessionContext, type SessionState } from './session'

const IDLE_MINUTES = 30
const ACTIVITY_KEY = 'afyatech.last-activity'

async function loadProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles')
    .select('id, full_name, email, role, status, facility_id, must_change_password, facility:facilities!profiles_facility_id_fkey(name)').eq('id', userId).maybeSingle()
  if (error) throw error
  if (!data || data.status !== 'active') return null
  return {
    id: data.id, fullName: data.full_name, email: data.email, role: data.role, facilityId: data.facility_id,
    facilityName: data.facility?.name ?? null, mustChangePassword: data.must_change_password,
  }
}

const idleSince = () => Date.now() - Number(localStorage.getItem(ACTIVITY_KEY) ?? Date.now())

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  // undefined: not known yet. null: nobody is signed in.
  const [userId, setUserId] = useState<string | null | undefined>(undefined)
  const [recovering, setRecovering] = useState(false)

  const signOut = useCallback(async () => {
    localStorage.removeItem(ACTIVITY_KEY)
    await supabase.auth.signOut({ scope: 'local' })
  }, [])

  useEffect(() => {
    // Also covers a browser that was closed without signing out.
    if (idleSince() > IDLE_MINUTES * 60_000) void signOut()
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (event === 'SIGNED_OUT') {
        setRecovering(false)
        // Nothing of the previous user may stay in memory on a shared computer.
        queryClient.clear()
      }
      setUserId(session?.user.id ?? null)
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient, signOut])

  // Signs out after half an hour without any input, in all tabs together.
  useEffect(() => {
    if (!userId) return
    let written = 0
    const touch = () => {
      if (Date.now() - written < 15_000) return
      written = Date.now()
      localStorage.setItem(ACTIVITY_KEY, String(written))
    }
    touch()
    const events = ['pointerdown', 'keydown', 'scroll', 'visibilitychange'] as const
    events.forEach((name) => window.addEventListener(name, touch, { passive: true, capture: true }))
    const timer = setInterval(() => {
      if (idleSince() > IDLE_MINUTES * 60_000) void signOut()
    }, 30_000)
    return () => {
      events.forEach((name) => window.removeEventListener(name, touch, { capture: true }))
      clearInterval(timer)
    }
  }, [userId, signOut])

  const profile = useQuery({
    queryKey: ['profile', userId], queryFn: () => loadProfile(userId!), enabled: Boolean(userId), staleTime: 60_000, refetchOnWindowFocus: true,
  })

  const value = useMemo(() => {
    let state: SessionState
    if (userId === undefined) state = { status: 'loading' }
    else if (userId === null) state = { status: 'signed-out' }
    else if (profile.data) state = { status: 'ready', profile: profile.data }
    else if (profile.data === null) state = { status: 'no-access' }
    else if (profile.error) state = { status: 'error', error: profile.error }
    else state = { status: 'loading' }
    return { state, recovering, finishRecovery: () => setRecovering(false), refresh: () => void profile.refetch(), signOut }
  }, [userId, profile, recovering, signOut])

  return <SessionContext value={value}>{children}</SessionContext>
}
