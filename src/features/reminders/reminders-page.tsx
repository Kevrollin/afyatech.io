import { Play } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { RunSummary } from '@shared/reminders.ts'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { type Column, DataTable, Pagination } from '@/components/ui/data-table'
import { ConfirmDialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, LoadingRows, Notice } from '@/components/ui/feedback'
import { Panel } from '@/components/ui/panel'
import { Status } from '@/components/ui/status'
import { FilterDate, FilterSelect, SearchBox, Toolbar } from '@/components/ui/toolbar'
import { useToast } from '@/components/ui/use-toast'
import { useProfile } from '@/features/auth/session'
import { useSettings } from '@/features/settings/api'
import { formatDateTime, formatRelativeDay, formatTime, formatWhen, plural } from '@/lib/format'
import { useListState } from '@/lib/hooks'
import * as labels from '@/lib/labels'
import { PAGE_SIZE, type ReminderRow, useReminderRuns, useReminders, useRunReminders } from './api'

const DEFAULTS = { status: 'pending', q: '', from: '', to: '' }

/** "2 simulated, 1 not sent" */
function outcome(run: Pick<RunSummary, 'sent' | 'simulated' | 'skipped' | 'failed' | 'retried'>): string {
  return [
    run.sent && `${run.sent} accepted by the provider`, run.simulated && `${run.simulated} simulated`, run.skipped && `${run.skipped} not sent`,
    run.failed && `${run.failed} failed`, run.retried && `${run.retried} to be tried again`,
  ].filter(Boolean).join(', ') || 'Nothing was due'
}

const clock = (time: string) => time.slice(0, 5)

export default function RemindersPage() {
  const isAdmin = useProfile().role === 'admin'
  const { data: settings } = useSettings()
  const toast = useToast()
  const { values, page, set, filtered, reset } = useListState(DEFAULTS)
  const { data, error, isLoadingError, isPending, isPlaceholderData, refetch } = useReminders(values, page)
  const run = useRunReminders()
  const [sending, setSending] = useState<ReminderRow | null>(null)

  const runScheduler = () => run.mutateAsync(undefined).then((summary) => toast.success(`${outcome(summary)}.`), toast.error)
  const sendNow = (reminder: ReminderRow) => run.mutateAsync(reminder.id)
    .then((summary) => {
      if (summary.failed + summary.retried + summary.skipped > 0) toast.error(`The reminder was not sent: ${outcome(summary)}. The list shows the reason.`)
      else toast.success(summary.simulated ? 'Reminder simulated. No SMS left the system.' : 'The provider accepted the reminder.')
    }, toast.error)
    .finally(() => setSending(null))

  const canSend = (row: ReminderRow) => row.status === 'pending' && new Date(row.appointment_time) > new Date()
  const columns: Column<ReminderRow>[] = [
    { header: 'Send at', cell: (row) => <span className="font-medium whitespace-nowrap text-ink">{formatRelativeDay(row.scheduled_for)}, {formatTime(row.scheduled_for)}</span> },
    { header: 'Mother', cell: (row) => <Link to={`/mothers/${row.mother.id}`} className="link">{row.mother.full_name}</Link> },
    { header: 'Appointment', cell: (row) => <><span className="block whitespace-nowrap">{formatDateTime(row.appointment_time)}</span>{row.appointment && <span className="block text-[0.9375rem] text-muted">{labels.appointmentType[row.appointment.type]}{row.appointment.facility && `, ${row.appointment.facility.name}`}</span>}</> },
    {
      header: 'Status',
      cell: (row) => (
        <>
          <Status {...labels.reminderStatus[row.status]} />
          <ReminderReason row={row} />
        </>
      ),
    },
    { header: 'Actions', cell: (row) => canSend(row) && <Button size="sm" variant="quiet" className="-my-1.5 -ml-3" onClick={() => setSending(row)}>Send now</Button> },
  ]

  return (
    <>
      <PageHeader
        title="Reminders"
        description={settings && (settings.reminders_enabled
          ? `Sent ${plural(settings.reminder_lead_hours, 'hour')}${settings.second_reminder_lead_hours ? ` and ${plural(settings.second_reminder_lead_hours, 'hour')}` : ''} before each appointment, between ${clock(settings.send_window_start)} and ${clock(settings.send_window_end)}. The scheduler checks every five minutes.`
          : 'Automatic reminders are turned off.')}
        actions={isAdmin && <Button icon={Play} busy={run.isPending && !run.variables} onClick={() => void runScheduler()}>Run scheduler now</Button>}
      />
      {settings && !settings.reminders_enabled && (
        <div className="mb-5"><Notice tone="warn" title="Automatic reminders are off">Reminders are still planned, but none are sent until an administrator turns them on in the settings.</Notice></div>
      )}
      <Panel padded={false}>
        <Toolbar onReset={filtered ? reset : undefined}>
          <SearchBox label="Search by name" placeholder="Name of the mother" value={values.q} onChange={(q) => set({ q })} />
          <FilterSelect label="Status" value={values.status} onChange={(status) => set({ status })} choices={[...labels.options(labels.reminderStatus), { value: 'all', label: 'All' }]} />
          <FilterDate label="From" value={values.from} max={values.to || undefined} onChange={(from) => set({ from })} />
          <FilterDate label="To" value={values.to} min={values.from || undefined} onChange={(to) => set({ to })} />
        </Toolbar>
        {isLoadingError ? <div className="p-5"><ErrorState error={error} onRetry={() => void refetch()} /></div>
          : isPending ? <LoadingRows />
          : data.rows.length === 0 ? <EmptyState title={values.status === 'pending' && !values.q && !values.from && !values.to ? 'No reminders are planned' : 'No reminders match'}>Reminders are planned automatically when an appointment is booked.</EmptyState>
          : (
            <>
              <DataTable
                caption="Reminders" rows={data.rows} rowKey={(row) => row.id} columns={columns} fetching={isPlaceholderData}
                compact={(row) => (
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold text-ink">{formatRelativeDay(row.scheduled_for)}, {formatTime(row.scheduled_for)}</span>
                      <span className="text-[0.9375rem]"><Status {...labels.reminderStatus[row.status]} /></span>
                    </div>
                    <p><Link to={`/mothers/${row.mother.id}`} className="link">{row.mother.full_name}</Link></p>
                    <p className="text-[0.9375rem] text-muted">Appointment {formatDateTime(row.appointment_time)}</p>
                    <ReminderReason row={row} />
                    {canSend(row) && <Button size="sm" onClick={() => setSending(row)}>Send now</Button>}
                  </div>
                )}
              />
              <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={(next) => set({ page: String(next) })} />
            </>
          )}
      </Panel>
      <Runs />
      {sending && (
        <ConfirmDialog title="Send this reminder now?" confirm="Send now" busy={run.isPending} onClose={() => setSending(null)} onConfirm={() => void sendNow(sending)}>
          <p><strong className="text-ink">{sending.mother.full_name}</strong>, appointment on {formatDateTime(sending.appointment_time)}.</p>
          <p>It replaces the planned reminder, so she does not receive it twice. Her consent is checked again before anything is sent.</p>
        </ConfirmDialog>
      )}
    </>
  )
}

function ReminderReason({ row }: { row: ReminderRow }) {
  const waiting = row.status === 'pending' && row.mother.consent_status !== 'opted_in'
  return (
    <>
      {waiting && <span className="block max-w-72 text-[0.9375rem] text-warn">Will not be sent: {labels.consentStatus[row.mother.consent_status].label.toLowerCase()}</span>}
      {row.outcome_reason && <span className="block max-w-72 text-[0.9375rem] text-muted">{row.outcome_reason}</span>}
      {row.attempts > 1 && <span className="block text-[0.9375rem] text-muted">{row.attempts} attempts</span>}
      {row.message_id && <Link className="link text-[0.9375rem]" to={`/messages?message=${row.message_id}`}>View message</Link>}
    </>
  )
}

function Runs() {
  const { data, isLoadingError } = useReminderRuns()
  if (isLoadingError) return <p className="mt-5 text-bad">The recent runs could not be loaded.</p>
  if (!data?.length) return null
  return (
    <Panel title="Recent runs" description="Runs of the scheduler that found something to do." className="mt-5" padded={false}>
      <ul className="divide-y divide-line">
        {data.map((run) => (
          <li key={run.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 px-4 py-2.5 sm:px-5">
            <span className={run.error ? 'text-bad' : ''}>{run.error ? 'Stopped with an error' : outcome(run)}</span>
            <span className="text-[0.9375rem] text-muted">{run.trigger === 'cron' ? 'Automatic' : `By ${run.staff?.full_name ?? 'staff'}`}, {formatWhen(run.started_at)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
