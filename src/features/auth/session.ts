import { createContext, use } from 'react'
import type { Enums } from '@/lib/supabase'

export interface Profile {
  id: string
  fullName: string
  email: string
  role: Enums['app_role']
  facilityId: string | null
  facilityName: string | null
  mustChangePassword: boolean
}

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  /** Signed in, but without an active profile: suspended, or never set up. */
  | { status: 'no-access' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; profile: Profile }

export interface SessionValue {
  state: SessionState
  /** Set after opening a recovery link: the only thing to do then is to choose a new password. */
  recovering: boolean
  finishRecovery: () => void
  refresh: () => void
  signOut: () => Promise<void>
}

export const SessionContext = createContext<SessionValue | null>(null)

export function useSession(): SessionValue {
  const value = use(SessionContext)
  if (!value) throw new Error('useSession needs a SessionProvider')
  return value
}

/** The signed-in user. Only for pages behind RequireSession. */
export function useProfile(): Profile {
  const { state } = useSession()
  if (state.status !== 'ready') throw new Error('useProfile is only available after signing in')
  return state.profile
}
