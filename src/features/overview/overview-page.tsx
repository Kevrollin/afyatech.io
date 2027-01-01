import { useQueryClient } from '@tanstack/react-query'
import { CalendarPlus, ChevronRight, Smartphone, UserPlus } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Link } from 'react-router'
import { formatPhone } from '@shared/phone.ts'
import { PageHeader } from '@/components/layout/page-header'
import { Button, ButtonLink } from '@/components/ui/button'
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/feedback'
import { Figures } from '@/components/ui/figures'
import { Panel } from '@/components/ui/panel'
import { SimulatedTag } from '@/components/ui/status'
import { useActivity } from '@/features/activity/api'
import { activityText } from '@/features/activity/activity-text'
import { useAppointments } from '@/features/appointments/api'
import { AppointmentForm } from '@/features/appointments/appointment-form'
import { ReminderNote } from '@/features/appointments/reminder-note'
import { useProfile } from '@/features/auth/session'
import { useMessages } from '@/features/messages/api'
import { Direction, MessageStatus } from '@/features/messages/message-marks'
import { formatLongDate, formatRelativeDay, formatTime, formatWhen, plural } from '@/lib/format'
import * as labels from '@/lib/labels'
import { useAttention, useSummary } from './api'

const UPCOMING = { view: 'upcoming', q: '', type: '', facility: '', from: '', to: '' }
const LATEST = { view: 'all', q: '', status: '', kind: '', from: '', to: '' }

export default function OverviewPage() {
  const profile = useProfile()
  const [booking, setBooking] = useState(false)
  const { data: summary, error, isLoadingError, refetch } = useSummary()

  return (
    <>
      <PageHeader
        title="Overview" description={<>{formatLongDate(new Date())}, {profile.facilityName ?? 'all facilities'}</>}
        actions={(
          <>
            <ButtonLink to="/simulator" icon={Smartphone}>Simulator</ButtonLink>
            <Button icon={CalendarPlus} onClick={() => setBooking(true)}>Book appointment</Button>
            <ButtonLink to="/mothers/new" variant="primary" icon={UserPlus}>Register mother</ButtonLink>
          </>
        )}
      />
      {isLoadingError ? <ErrorState error={error} onRetry={() => void refetch()} /> : (
        <div className="grid divide-line rounded-lg border border-line bg-white shadow-panel max-xl:divide-y xl:grid-cols-[3fr_3fr_4fr] xl:divide-x">
          {summary ? (
            <>
              <Figures title="Mothers" items={[
                { label: 'Registered', value: summary.mothers.total, to: '/mothers?status=all' }, { label: 'Active', value: summary.mothers.active, to: '/mothers' },
                { label: 'Receive SMS', value: summary.mothers.opted_in, to: '/mothers?consent=opted_in' },
              ]} />
              <Figures title="Appointments" items={[
                { label: 'Upcoming', value: summary.appointments.upcoming, to: '/appointments' }, { label: 'Next 7 days', value: summary.appointments.next_7_days },
                { label: 'Today', value: summary.appointments.today },
              ]} />
              <Figures title="Messages" note="last 30 days" items={[
                { label: 'Received', value: summary.messages.received, to: '/messages?view=inbox' }, { label: 'Sent', value: summary.messages.sent, to: '/messages?view=sent' },
                { label: 'Pending', value: summary.messages.pending, to: '/messages?status=queued' }, { label: 'Failed', value: summary.messages.failed, to: '/messages?status=failed', alert: true },
              ]} />
            </>
          ) : ['Mothers', 'Appointments', 'Messages'].map((title) => <div key={title} className="h-31 animate-pulse px-5 py-4" role="status"><span className="text-muted">{title}</span></div>)}
        </div>
      )}
      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start">
        <div className="min-w-0 space-y-5">
          <Upcoming />
          <LatestMessages />
        </div>
        <div className="grid gap-5 md:max-xl:grid-cols-2 md:max-xl:items-start">
          <Attention needsOutcome={summary?.appointments.needs_outcome} failed={Boolean(error)} />
          <RecentActivity />
        </div>
      </div>
      {booking && <AppointmentForm onClose={() => setBooking(false)} />}
    </>
  )
}

const more = (to: string, text: string) => <Link to={to} className="link inline-flex items-center gap-0.5 leading-7">{text}<ChevronRight className="size-4" aria-hidden /></Link>

function Upcoming() {
  const { data, error, isLoadingError, isPending, refetch } = useAppointments(UPCOMING, 1)
  return (
    <Panel title="Upcoming appointments" padded={false} action={more('/appointments', 'All appointments')}>
      {isLoadingError ? <div className="p-5"><ErrorState error={error} onRetry={() => void refetch()} /></div>
        : isPending ? <LoadingRows rows={4} />
        : data.rows.length === 0 ? <EmptyState title="No upcoming appointments">Book one to have a reminder planned automatically.</EmptyState>
        : (
          <ul className="divide-y divide-line">
            {data.rows.slice(0, 6).map((row) => (
              <li key={row.id} className="grid gap-x-5 gap-y-0.5 px-4 py-3 sm:grid-cols-[9.5rem_minmax(0,1fr)_minmax(0,1fr)] sm:px-5">
                <span className="font-medium text-ink">{formatRelativeDay(row.scheduled_at)}, {formatTime(row.scheduled_at)}</span>
                <span><Link to={`/mothers/${row.mother.id}`} className="link">{row.mother.full_name}</Link><span className="block text-[0.9375rem] text-muted">{labels.appointmentType[row.type]}</span></span>
                <span className="text-[0.9375rem] text-muted"><span className="block sm:text-body">Reminder</span><ReminderNote appointment={row} consent={row.mother.consent_status} /></span>
              </li>
            ))}
          </ul>
        )}
    </Panel>
  )
}

function LatestMessages() {
  const { data, error, isLoadingError, isPending, refetch } = useMessages(LATEST, 1)
  return (
    <Panel title="Latest messages" padded={false} action={more('/messages', 'SMS Centre')}>
      {isLoadingError ? <div className="p-5"><ErrorState error={error} onRetry={() => void refetch()} /></div>
        : isPending ? <LoadingRows rows={4} />
        : data.rows.length === 0 ? <EmptyState title="No messages yet">Send the first one with the simulator.</EmptyState>
        : (
          <ul className="divide-y divide-line">
            {data.rows.slice(0, 7).map((row) => (
              <li key={row.id}>
                <Link to={`/messages?message=${row.id}`} className="flex gap-3 px-4 py-3 hover:bg-paper sm:px-5">
                  <Direction message={row} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="font-medium text-ink">{row.mother?.full_name ?? formatPhone(row.phone)}</span>
                      <span className="flex flex-wrap items-center gap-x-2 text-[0.9375rem] text-muted">
                        {/* The arrow already says that a message came in. */}
                        {row.direction === 'inbound' && row.provider === 'simulator' ? <SimulatedTag /> : <MessageStatus message={row} />}
                        <span className="whitespace-nowrap">{formatWhen(row.created_at)}</span>
                      </span>
                    </span>
                    <span className="line-clamp-1">{row.body ?? 'Text deleted after the retention period'}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
    </Panel>
  )
}

/** "Nothing right now" is only said when everything was really checked. */
function Attention({ needsOutcome, failed }: { needsOutcome?: number; failed: boolean }) {
  const queryClient = useQueryClient()
  const { data, error } = useAttention()
  const items: { count: number; text: string; to: string }[] = [
    ...(needsOutcome ? [{ count: needsOutcome, text: `${plural(needsOutcome, 'past appointment')} without an outcome`, to: '/appointments?view=open' }] : []),
    ...(data ? [
      { count: data.notAsked, text: `${plural(data.notAsked, 'mother')} not yet asked for SMS consent`, to: '/mothers?consent=not_recorded' },
      { count: data.problems, text: `${plural(data.problems, 'message')} failed or without a clear outcome this week`, to: `/messages?view=problems&from=${data.weekAgo}` },
      { count: data.review, text: `${plural(data.review, 'text')} waiting for clinical review`, to: '/content?view=review' },
    ] : []),
  ].filter(({ count }) => count > 0)
  let note: ReactNode = null
  if (failed || error) {
    note = (
      <p className="px-4 py-3 text-bad sm:px-5">
        Not everything could be checked.{' '}
        <button type="button" className="link" onClick={() => void queryClient.refetchQueries({ queryKey: ['overview'] })}>Try again</button>
      </p>
    )
  }
  else if (!data || needsOutcome === undefined) note = <LoadingRows rows={2} />
  else if (!items.length) note = <p className="px-4 py-4 text-muted sm:px-5">Nothing right now.</p>
  return (
    <Panel title="Needs attention" padded={false}>
      <div className="divide-y divide-line">
        {items.length > 0 && (
          <ul className="divide-y divide-line">
            {items.map(({ text, to }) => (
              <li key={to}><Link to={to} className="flex items-center justify-between gap-3 px-4 py-3 text-ink hover:bg-paper sm:px-5">{text}<ChevronRight className="size-4 shrink-0 text-muted" aria-hidden /></Link></li>
            ))}
          </ul>
        )}
        {note}
      </div>
    </Panel>
  )
}

function RecentActivity() {
  const { data, isLoadingError } = useActivity({ pageSize: 8 })
  const isAdmin = useProfile().role === 'admin'
  let content: ReactNode
  if (isLoadingError) content = <p className="px-4 py-4 text-muted sm:px-5">The activity could not be loaded.</p>
  else if (!data) content = <LoadingRows rows={4} />
  else if (!data.rows.length) content = <p className="px-4 py-4 text-muted sm:px-5">Nothing has happened yet.</p>
  else {
    content = (
      <ol className="divide-y divide-line">
        {data.rows.map((row) => (
          <li key={row.id} className="px-4 py-2.5 sm:px-5">
            <p className="leading-6">{activityText(row)}{row.mother && <>, <Link to={`/mothers/${row.mother.id}`} className="link">{row.mother.full_name}</Link></>}</p>
            <p className="text-[0.9375rem] text-muted">{row.actor_name}, {formatWhen(row.created_at)}</p>
          </li>
        ))}
      </ol>
    )
  }
  return <Panel title="Recent activity" padded={false} action={isAdmin && more('/settings/activity', 'Activity log')}>{content}</Panel>
}
