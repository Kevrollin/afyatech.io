import { useQueryClient } from '@tanstack/react-query'
import { FlaskConical, LogOut, Menu, WifiOff, X } from 'lucide-react'
import { Suspense, useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { IconButton } from '@/components/ui/button'
import { LoadingPage } from '@/components/ui/feedback'
import { useProfile, useSession } from '@/features/auth/session'
import { useSettings } from '@/features/settings/api'
import * as labels from '@/lib/labels'
import { LiveContext, type LiveStatus, useLiveStatus, useLiveUpdates } from '@/lib/live'
import { useOutdated } from '@/lib/query-client'
import { ErrorBoundary } from './error-boundary'
import { navigation } from './navigation'
import { Wordmark } from './wordmark'

export function AppShell() {
  const live = useLiveUpdates()
  const { data: settings } = useSettings()
  const main = useRef<HTMLElement>(null)
  const { pathname } = useLocation()

  // A new page starts at the top, like any other page on the web. The braces matter: current browsers
  // return a promise from scrollTo, and an effect may only return its clean-up function.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <LiveContext value={live}>
      <a href="#content" className="sr-only z-50 rounded-md bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3" onClick={() => main.current?.focus()}>
        Skip to content
      </a>
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15.5rem_minmax(0,1fr)]">
        <div className="sticky top-0 hidden h-dvh border-r border-line lg:block"><Sidebar /></div>
        <div className="min-w-0">
          <MobileBar />
          {settings?.demo_mode && (
            <p className="flex items-start gap-2 border-b border-line bg-sunken px-4 py-2 text-[0.9375rem] sm:px-8">
              <FlaskConical className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
              <span><strong className="font-semibold text-ink">Demonstration environment.</strong> Use fictional records only.</span>
            </p>
          )}
          <OutdatedNotice />
          <main id="content" ref={main} tabIndex={-1} className="mx-auto max-w-[84rem] px-4 py-6 outline-none sm:px-8 sm:py-8">
            <ErrorBoundary path={pathname}>
              <Suspense fallback={<LoadingPage />}><Outlet /></Suspense>
            </ErrorBoundary>
          </main>
        </div>
      </div>
    </LiveContext>
  )
}

/** A failed refresh keeps the page as it is. This says so. */
function OutdatedNotice() {
  const queryClient = useQueryClient()
  if (!useOutdated()) return null
  return (
    <div role="status" className="flex items-start gap-2 border-b border-line bg-warn-soft px-4 py-2 text-[0.9375rem] text-ink sm:px-8">
      <WifiOff className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
      <p>
        The latest changes could not be loaded. What you see may be out of date.{' '}
        <button type="button" className="link" onClick={() => void queryClient.refetchQueries({ type: 'active' })}>Try again</button>
      </p>
    </div>
  )
}

function MobileBar() {
  const drawer = useRef<HTMLDialogElement>(null)
  const { pathname } = useLocation()
  useEffect(() => {
    drawer.current?.close()
  }, [pathname])
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-paper py-2 pr-4 pl-2 lg:hidden">
      <div className="flex items-center gap-1">
        <IconButton icon={Menu} label="Open menu" onClick={() => drawer.current?.showModal()} />
        <Link to="/"><Wordmark /></Link>
      </div>
      <LiveIndicator />
      <dialog
        ref={drawer} aria-label="Menu" className="m-0 h-dvh max-h-dvh w-72 max-w-[85vw] bg-paper p-0 shadow-float"
        onPointerDown={(event) => { if (event.target === drawer.current) drawer.current?.close() }}
      >
        <div className="relative h-full">
          <IconButton icon={X} label="Close menu" className="absolute top-3 right-2 z-10" onClick={() => drawer.current?.close()} />
          <Sidebar />
        </div>
      </dialog>
    </header>
  )
}

function Sidebar() {
  const profile = useProfile()
  const { signOut } = useSession()
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="px-5 pt-5 pb-4"><Link to="/" className="inline-block rounded-md"><Wordmark /></Link></div>
      <nav aria-label="Main" className="flex-1 space-y-5 px-3">
        {navigation.map((group, i) => {
          const items = group.items.filter((item) => item.roles.includes(profile.role))
          if (!items.length) return null
          return (
            <div key={group.label ?? i}>
              {group.label && <p className="px-2.5 pb-1 text-[0.875rem] text-muted">{group.label}</p>}
              <ul className="space-y-0.5">
                {items.map(({ to, label, icon: Icon }) => (
                  <li key={to}>
                    <NavLink
                      to={to} end={to === '/'}
                      className="flex min-h-10 items-center gap-3 rounded-md px-2.5 py-1.5 font-medium text-body hover:bg-sunken aria-[current=page]:bg-accent-soft aria-[current=page]:font-semibold aria-[current=page]:text-accent-deep"
                    >
                      <Icon className="size-4.5 shrink-0" aria-hidden />{label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </nav>
      <div className="mt-6 border-t border-line px-3 py-3">
        <div className="mb-1 hidden px-2.5 lg:block"><LiveIndicator /></div>
        <div className="flex items-center gap-1">
          <Link to="/account" className="min-w-0 flex-1 rounded-md px-2.5 py-1.5 hover:bg-sunken">
            <span className="block truncate font-semibold text-ink">{profile.fullName}</span>
            <span className="line-clamp-2 text-[0.9375rem] leading-5 text-muted">{profile.facilityName ?? labels.role[profile.role]}</span>
          </Link>
          <IconButton icon={LogOut} label="Sign out" onClick={() => void signOut()} />
        </div>
      </div>
    </div>
  )
}

const LIVE: Record<LiveStatus, { text: string; explanation: string; dot: string }> = {
  live: { text: 'Live', explanation: 'New messages and changes appear by themselves.', dot: 'bg-good' },
  connecting: { text: 'Connecting', explanation: 'Setting up the live connection.', dot: 'bg-[#8a979e]' },
  polling: { text: 'Updates every 30 s', explanation: 'The live connection is interrupted. The page refreshes itself every 30 seconds.', dot: 'bg-[#c07f14]' },
}

const OUTDATED = { text: 'Not up to date', explanation: 'The latest changes could not be loaded.', dot: 'bg-[#c07f14]' }

function LiveIndicator() {
  const live = LIVE[useLiveStatus()]
  // A lost network shows first in a failed refresh. The live connection notices it only a while later.
  const { text, explanation, dot } = useOutdated() ? OUTDATED : live
  return (
    <span className="inline-flex items-center gap-2 text-[0.9375rem] text-muted" title={explanation}>
      <span className={`size-2 rounded-full ${dot}`} aria-hidden />{text}
    </span>
  )
}
