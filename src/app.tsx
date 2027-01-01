import { type ComponentType, lazy, type ReactNode, useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/layout/app-shell'
import { ButtonLink } from './components/ui/button'
import { EmptyState } from './components/ui/feedback'
import { ErrorBoundary } from './components/layout/error-boundary'
import { ForgotPasswordPage } from './features/auth/forgot-password'
import { RequireRole, RequireSession } from './features/auth/guards'
import { ResetPasswordPage } from './features/auth/new-password'
import { useProfile } from './features/auth/session'
import { SignInPage } from './features/auth/sign-in'
import { loadPage } from './lib/load-page'

// Each area of the dashboard is a separate download, so the first page appears quickly.
const downloads: (() => Promise<unknown>)[] = []
const page = (load: () => Promise<{ default: ComponentType }>) => {
  downloads.push(load)
  return lazy(() => loadPage(load))
}
const OverviewPage = page(() => import('./features/overview/overview-page'))
const MothersPage = page(() => import('./features/mothers/mothers-page'))
const RegisterMotherPage = page(() => import('./features/mothers/register-mother-page'))
const MotherPage = page(() => import('./features/mothers/mother-page'))
const PregnanciesPage = page(() => import('./features/pregnancies/pregnancies-page'))
const AppointmentsPage = page(() => import('./features/appointments/appointments-page'))
const MessagesPage = page(() => import('./features/messages/messages-page'))
const SimulatorPage = page(() => import('./features/messages/simulator-page'))
const RemindersPage = page(() => import('./features/reminders/reminders-page'))
const ContentPage = page(() => import('./features/content/content-page'))
const ContentEditorPage = page(() => import('./features/content/content-editor-page'))
const FacilitiesPage = page(() => import('./features/facilities/facilities-page'))
const ReportsPage = page(() => import('./features/reports/reports-page'))
const SettingsPage = page(() => import('./features/settings/settings-page'))
const AccountPage = page(() => import('./features/account/account-page'))

const care = (children: ReactNode) => <RequireRole roles={['admin', 'health_worker']}>{children}</RequireRole>

/** Fetches the other pages a moment after the first one. They then open at once, even without a network. */
function FetchAhead() {
  useEffect(() => {
    // If one fails here, nothing is lost: it is fetched again when somebody opens the page.
    const timer = setTimeout(() => downloads.forEach((load) => void load().catch(() => undefined)), 2000)
    return () => clearTimeout(timer)
  }, [])
  return null
}

function StartPage() {
  return useProfile().role === 'content_reviewer' ? <Navigate to="/content" replace /> : <OverviewPage />
}

export function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route element={<RequireSession><AppShell /><FetchAhead /></RequireSession>}>
          <Route index element={<StartPage />} />
          <Route path="mothers" element={care(<MothersPage />)} />
          <Route path="mothers/new" element={care(<RegisterMotherPage />)} />
          <Route path="mothers/:id" element={care(<MotherPage />)} />
          <Route path="pregnancies" element={care(<PregnanciesPage />)} />
          <Route path="appointments" element={care(<AppointmentsPage />)} />
          <Route path="messages" element={care(<MessagesPage />)} />
          <Route path="simulator" element={care(<SimulatorPage />)} />
          <Route path="reminders" element={care(<RemindersPage />)} />
          <Route path="content" element={<ContentPage />} />
          <Route path="content/:key" element={<ContentEditorPage />} />
          <Route path="facilities" element={<FacilitiesPage />} />
          <Route path="reports" element={care(<ReportsPage />)} />
          <Route path="settings/:section?" element={<RequireRole roles={['admin']}><SettingsPage /></RequireRole>} />
          <Route path="account" element={<AccountPage />} />
          <Route path="*" element={<EmptyState title="Page not found" action={<ButtonLink to="/">Go to the start page</ButtonLink>}>The address may be wrong, or the page was moved.</EmptyState>} />
        </Route>
      </Routes>
    </ErrorBoundary>
  )
}
