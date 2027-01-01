import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { ToastProvider } from '@/components/ui/toast'
import { type Profile, SessionContext } from '@/features/auth/session'
import { createQueryClient } from '@/lib/query-client'

export const nurse: Profile = {
  id: 'nurse-1', fullName: 'Mercy Mfano', email: 'mercy@afyatech.example', role: 'health_worker', facilityId: 'facility-1', facilityName: 'Kisima Demo Health Centre',
  mustChangePassword: false,
}
export const admin: Profile = { ...nurse, id: 'admin-1', fullName: 'Faith Mfano', role: 'admin', facilityId: null, facilityName: null }

function Address() {
  const { pathname, search } = useLocation()
  return <output data-testid="address">{pathname}{search}</output>
}

/** Renders a page with everything around it: router, data, toasts and a signed-in person. */
export function show(page: ReactNode, { profile = nurse, path = '/' }: { profile?: Profile | null; path?: string } = {}) {
  const queryClient = createQueryClient({ retry: false })
  const session = profile && { state: { status: 'ready' as const, profile }, recovering: false, finishRecovery: () => undefined, refresh: () => undefined, signOut: () => Promise.resolve() }
  const user = userEvent.setup()
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>{session ? <SessionContext value={session}>{page}</SessionContext> : page}</ToastProvider>
        <Address />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { ...view, user, queryClient }
}
