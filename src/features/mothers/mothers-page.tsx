import { UserPlus } from 'lucide-react'
import { Link } from 'react-router'
import { gestation } from '@shared/dates.ts'
import { formatPhone } from '@shared/phone.ts'
import { PageHeader } from '@/components/layout/page-header'
import { ButtonLink } from '@/components/ui/button'
import { type Column, DataTable, Pagination } from '@/components/ui/data-table'
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/feedback'
import { Panel } from '@/components/ui/panel'
import { Status } from '@/components/ui/status'
import { FilterSelect, SearchBox, Toolbar } from '@/components/ui/toolbar'
import { useProfile } from '@/features/auth/session'
import { useFacilityChoices } from '@/features/facilities/api'
import { formatDate, formatRelativeDay, formatTime, plural, toDateInput } from '@/lib/format'
import { useListState } from '@/lib/hooks'
import * as labels from '@/lib/labels'
import { type MotherListRow, PAGE_SIZE, useMothers } from './api'

const DEFAULTS = { q: '', consent: '', status: 'active', language: '', facility: '', sort: '-registered' }

function weeks(row: MotherListRow) {
  const dueDate = row.pregnancies[0]?.due_date
  const age = dueDate ? gestation(dueDate, toDateInput()) : null
  return age ? `${age.weeks} weeks` : dueDate ? `Due ${formatDate(dueDate)}` : null
}

export default function MothersPage() {
  const isAdmin = useProfile().role === 'admin'
  const facilities = useFacilityChoices()
  const { values, page, set, filtered, reset } = useListState(DEFAULTS)
  const { data, error, isLoadingError, isPending, isPlaceholderData, refetch } = useMothers(values, page)

  const columns: Column<MotherListRow>[] = [
    {
      header: 'Name', sort: 'name',
      cell: (row) => <Link to={`/mothers/${row.id}`} className="link">{row.full_name}</Link>,
    },
    { header: 'Phone', cell: (row) => <span className="whitespace-nowrap tabular-nums">{formatPhone(row.phone)}</span> },
    { header: 'Pregnancy', from: 'lg', cell: (row) => weeks(row) ?? <span className="text-muted">None active</span> },
    {
      header: 'Next appointment',
      cell: (row) => row.appointments[0]
        ? <span className="whitespace-nowrap">{formatRelativeDay(row.appointments[0].scheduled_at)}, {formatTime(row.appointments[0].scheduled_at)}</span>
        : <span className="text-muted">None</span>,
    },
    { header: 'SMS consent', cell: (row) => <Status {...labels.consentStatus[row.consent_status]} /> },
    { header: 'Language', from: 'xl', cell: (row) => labels.language[row.preferred_language] },
    ...(isAdmin ? [{ header: 'Facility', from: 'xl' as const, cell: (row: MotherListRow) => row.facility?.name }] : []),
    { header: 'Registered', sort: 'registered', from: 'xl', cell: (row) => <span className="whitespace-nowrap">{formatDate(row.created_at)}</span> },
  ]

  return (
    <>
      <PageHeader
        title="Mothers" description={data ? `${plural(data.total, 'record')}${filtered ? ' found' : ''}` : undefined}
        actions={<ButtonLink to="/mothers/new" variant="primary" icon={UserPlus}>Register mother</ButtonLink>}
      />
      <Panel padded={false}>
        <Toolbar onReset={filtered ? reset : undefined}>
          <SearchBox label="Search mothers" placeholder="Name or phone number" value={values.q} onChange={(q) => set({ q })} />
          <FilterSelect label="SMS consent" value={values.consent} onChange={(consent) => set({ consent })} choices={[{ value: '', label: 'All' }, ...labels.options(labels.consentStatus)]} />
          <FilterSelect label="Language" value={values.language} onChange={(language) => set({ language })} choices={[{ value: '', label: 'All' }, ...labels.options(labels.language)]} />
          {isAdmin && <FilterSelect label="Facility" value={values.facility} onChange={(facility) => set({ facility })} choices={[{ value: '', label: 'All' }, ...facilities]} />}
          <FilterSelect label="Record" value={values.status} onChange={(status) => set({ status })} choices={[...labels.options(labels.recordStatus), { value: 'all', label: 'All' }]} />
        </Toolbar>
        {isLoadingError ? <div className="p-5"><ErrorState error={error} onRetry={() => void refetch()} /></div>
          : isPending ? <LoadingRows />
          : data.rows.length === 0 ? (
            filtered
              ? <EmptyState title="No records match">Try a different name or clear the filters.</EmptyState>
              : <EmptyState title="No mothers registered yet" action={<ButtonLink to="/mothers/new" variant="primary" icon={UserPlus}>Register mother</ButtonLink>}>Register the first mother to plan appointments and send reminders.</EmptyState>
          ) : (
            <>
              <DataTable
                caption="Mothers" rows={data.rows} rowKey={(row) => row.id} columns={columns} sort={values.sort} onSort={(sort) => set({ sort })} fetching={isPlaceholderData}
                compact={(row) => (
                  <Link to={`/mothers/${row.id}`} className="block">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold text-accent">{row.full_name}</span>
                      <span className="text-[0.9375rem] whitespace-nowrap text-muted">{weeks(row)}</span>
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 text-[0.9375rem]">
                      <span className="tabular-nums">{formatPhone(row.phone)}</span>
                      <Status {...labels.consentStatus[row.consent_status]} />
                    </span>
                    {row.appointments[0] && <span className="mt-0.5 block text-[0.9375rem] text-muted">Next: {formatRelativeDay(row.appointments[0].scheduled_at)}, {formatTime(row.appointments[0].scheduled_at)}</span>}
                  </Link>
                )}
              />
              <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={(next) => set({ page: String(next) })} />
            </>
          )}
      </Panel>
    </>
  )
}
