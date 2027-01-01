import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Button, ButtonLink } from '@/components/ui/button'
import { EmptyState, ErrorState, LoadingPage } from '@/components/ui/feedback'
import type { Enums } from '@/lib/supabase'
import { AuthLayout } from './auth-layout'
import { FirstPasswordPage } from './new-password'
import { useProfile, useSession } from './session'

/** Everything behind this needs an active staff account. The database enforces the same on its own. */
export function RequireSession({ children }: { children: ReactNode }) {
  const { state, recovering, refresh, signOut } = useSession()
  const location = useLocation()
  switch (state.status) {
    case 'loading':
      return <LoadingPage />
    case 'signed-out':
      return <Navigate to="/sign-in" replace state={{ from: `${location.pathname}${location.search}` }} />
    case 'no-access':
      return (
        <AuthLayout title="No access" intro="This account is not active. Please contact your administrator.">
          <Button onClick={() => void signOut()}>Sign out</Button>
        </AuthLayout>
      )
    case 'error':
      return <div className="mx-auto max-w-lg p-8"><ErrorState error={state.error} onRetry={refresh} /></div>
    case 'ready':
      if (recovering) return <Navigate to="/reset-password" replace />
      return state.profile.mustChangePassword ? <FirstPasswordPage /> : children
  }
}

export function RequireRole({ roles, children }: { roles: Enums['app_role'][]; children: ReactNode }) {
  const { role } = useProfile()
  if (roles.includes(role)) return children
  return (
    <EmptyState title="This page is not part of your role" action={<ButtonLink to="/">Go to the start page</ButtonLink>}>
      If you need it for your work, ask your administrator.
    </EmptyState>
  )
}
