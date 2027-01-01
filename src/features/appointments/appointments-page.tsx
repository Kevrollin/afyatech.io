import { CalendarPlus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { type Column, DataTable, Pagination } from '@/components/ui/data-table'
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/feedback'
import { Panel } from '@/components/ui/panel'
import { Status } from '@/components/ui/status'
import { FilterDate, FilterSelect, SearchBox, Toolbar, ViewTabs } from '@/components/ui/toolbar'
import { useProfile } from '@/features/auth/session'
import { useFacilityChoices } from '@/features/facilities/api'
import { formatDate, formatRelativeDay, formatTime, isNearToday } from '@/lib/format'
import { useListState } from '@/lib/hooks'
import * as labels from '@/lib/labels'
import { type AppointmentRow, type AppointmentView, PAGE_SIZE, useAppointments, useOpenCount } from './api'
import { AppointmentActions } from './appointment-actions'
import { AppointmentForm } from './appointment-form'
import { ReminderNote } from './reminder-note'

const DEFAULTS = { view: 'upcoming', q: '', type: '', facility: '', from: '', to: '' }

const EMPTY: Record<AppointmentView, [string, string]> = {
  upcoming: ['No upcoming appointments', 'Book one to have a reminder planned automatically.'],
  open: ['Nothing to follow up', 'Every past appointment has an outcome.'],
  past: ['No past appointments', 'Completed and missed appointments appear here.'],
  cancelled: ['No cancelled appointments', 'Cancelled appointments stay on record and appear here.'],
  all: ['No appointments yet', 'Book the first appointment for a registered mother.'],
}

const motherOf = (row: AppointmentRow) => ({ ...row.mother, facility_id: row.facility_id })

export default function AppointmentsPage() {
  const isAdmin = useProfile().role === 'admin'
  const facilities = useFacilityChoices()
  const [booking, setBooking] = useState(false)
  const { values, page, set } = useListState(DEFAULTS)
  const { data, error, isLoadingError, isPending, isPlaceholderData, refetch } = useAppointments(values, page)
  const { data: open } = useOpenCount()
  const filtered = Boolean(values.q || values.type || values.facility || values.from || values.to)
  const [emptyTitle, emptyText] = EMPTY[values.view as AppointmentView] ?? EMPTY.all

  const columns: Column<AppointmentRow>[] = [
    {
      header: 'When',
      cell: (row) => (
        <>
          <span className="block font-medium whitespace-nowrap text-ink">{formatRelativeDay(row.scheduled_at)}, {formatTime(row.scheduled_at)}</span>
          <span className="block text-[0.9375rem] whitespace-nowrap text-muted">{[isNearToday(row.scheduled_at) && formatDate(row.scheduled_at), row.reschedule_count > 0 && 'moved'].filter(Boolean).join(', ')}</span>
        </>
      ),
    },
    {
      header: 'Mother',
      cell: (row) => (
        <>
          <Link to={`/mothers/${row.mother.id}`} className="link">{row.mother.full_name}</Link>
          {/* On tablets there is no room for these as columns. */}
          <span className="block lg:hidden">{labels.appointmentType[row.type]}</span>
          <span className="block text-[0.9375rem] text-muted lg:hidden">Reminder: <ReminderNote appointment={row} consent={row.mother.consent_status} /></span>
        </>
      ),
    },
    { header: 'Type', from: 'lg', cell: (row) => <>{labels.appointmentType[row.type]}{row.notes && <span className="block max-w-60 truncate text-[0.9375rem] text-muted" title={row.notes}>{row.notes}</span>}</> },
    ...(isAdmin ? [{ header: 'Facility', from: 'xl' as const, cell: (row: AppointmentRow) => row.facility?.name }] : []),
    { header: 'Reminder', from: 'lg', cell: (row) => <span className="block max-w-56"><ReminderNote appointment={row} consent={row.mother.consent_status} /></span> },
    { header: 'Status', cell: (row) => <><Status {...labels.appointmentStatus[row.status]} />{row.cancel_reason && <span className="block max-w-48 text-[0.9375rem] text-muted">{row.cancel_reason}</span>}</> },
    { header: 'Actions', cell: (row) => <AppointmentActions appointment={row} mother={motherOf(row)} /> },
  ]

  return (
    <>
      <PageHeader title="Appointments" actions={<Button variant="primary" icon={CalendarPlus} onClick={() => setBooking(true)}>Book appointment</Button>} />
      <Panel padded={false}>
        <ViewTabs
          label="Which appointments" value={values.view} onChange={(view) => set({ view })}
          choices={[
            { value: 'upcoming', label: 'Upcoming' }, { value: 'open', label: 'Needs an outcome', count: open },
            { value: 'past', label: 'Past' }, { value: 'cancelled', label: 'Cancelled' }, { value: 'all', label: 'All' },
          ]}
        />
        <Toolbar onReset={filtered ? () => set({ q: '', type: '', facility: '', from: '', to: '' }) : undefined}>
          <SearchBox label="Search by name" placeholder="Name of the mother" value={values.q} onChange={(q) => set({ q })} />
          <FilterSelect label="Type" value={values.type} onChange={(type) => set({ type })} choices={[{ value: '', label: 'All' }, ...labels.options(labels.appointmentType)]} />
          {isAdmin && <FilterSelect label="Facility" value={values.facility} onChange={(facility) => set({ facility })} choices={[{ value: '', label: 'All' }, ...facilities]} />}
          <FilterDate label="From" value={values.from} max={values.to || undefined} onChange={(from) => set({ from })} />
          <FilterDate label="To" value={values.to} min={values.from || undefined} onChange={(to) => set({ to })} />
        </Toolbar>
        {isLoadingError ? <div className="p-5"><ErrorState error={error} onRetry={() => void refetch()} /></div>
          : isPending ? <LoadingRows />
          : data.rows.length === 0 ? <EmptyState title={filtered ? 'No appointments match' : emptyTitle}>{filtered ? 'Try different filters.' : emptyText}</EmptyState>
          : (
            <>
              <DataTable
                caption="Appointments" rows={data.rows} rowKey={(row) => row.id} columns={columns} fetching={isPlaceholderData}
                compact={(row) => (
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold text-ink">{formatRelativeDay(row.scheduled_at)}, {formatTime(row.scheduled_at)}</span>
                      <span className="text-[0.9375rem]"><Status {...labels.appointmentStatus[row.status]} /></span>
                    </div>
                    <p><Link to={`/mothers/${row.mother.id}`} className="link">{row.mother.full_name}</Link><span className="text-muted">, {labels.appointmentType[row.type].toLowerCase()}</span></p>
                    <p className="text-[0.9375rem] text-muted">Reminder: <ReminderNote appointment={row} consent={row.mother.consent_status} /></p>
                    <AppointmentActions appointment={row} mother={motherOf(row)} />
                  </div>
                )}
              />
              <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={(next) => set({ page: String(next) })} />
            </>
          )}
      </Panel>
      {booking && <AppointmentForm onClose={() => setBooking(false)} />}
    </>
  )
}
