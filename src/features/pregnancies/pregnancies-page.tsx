import { Link } from 'react-router'
import { PageHeader } from '@/components/layout/page-header'
import { type Column, DataTable, Pagination } from '@/components/ui/data-table'
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/feedback'
import { Panel } from '@/components/ui/panel'
import { Status } from '@/components/ui/status'
import { FilterSelect, SearchBox, Toolbar } from '@/components/ui/toolbar'
import { useProfile } from '@/features/auth/session'
import { useFacilityChoices } from '@/features/facilities/api'
import { formatDate } from '@/lib/format'
import { useListState } from '@/lib/hooks'
import * as labels from '@/lib/labels'
import { PAGE_SIZE, type PregnancyRow, usePregnancies } from './api'
import { dueInText, gestationText } from './gestation-text'

const DEFAULTS = { q: '', status: 'active', facility: '', sort: 'due' }

export default function PregnanciesPage() {
  const isAdmin = useProfile().role === 'admin'
  const facilities = useFacilityChoices()
  const { values, page, set, filtered, reset } = useListState(DEFAULTS)
  const { data, error, isLoadingError, isPending, isPlaceholderData, refetch } = usePregnancies(values, page)

  const columns: Column<PregnancyRow>[] = [
    { header: 'Mother', cell: (row) => <Link to={`/mothers/${row.mother.id}`} className="link">{row.mother.full_name}</Link> },
    {
      header: 'Estimated due date', sort: 'due',
      cell: (row) => <><span className="whitespace-nowrap">{formatDate(row.due_date)}</span>{row.status === 'active' && <span className="text-muted"> ({dueInText(row.due_date)})</span>}</>,
    },
    {
      header: 'Pregnancy today',
      cell: (row) => row.status === 'active' ? gestationText(row.due_date) : row.ended_on ? <span className="text-muted">Closed {formatDate(row.ended_on)}</span> : <span className="text-muted">Closed</span>,
    },
    { header: 'Based on', from: 'lg', cell: (row) => labels.dueDateBasis[row.due_date_basis] },
    ...(isAdmin ? [{ header: 'Facility', from: 'xl' as const, cell: (row: PregnancyRow) => row.mother.facility?.name }] : []),
    { header: 'Status', cell: (row) => <Status {...labels.pregnancyStatus[row.status]} /> },
  ]

  return (
    <>
      <PageHeader title="Pregnancies" description="Weeks are counted back from the estimated due date. They help to plan appointments and are not a clinical assessment." />
      <Panel padded={false}>
        <Toolbar onReset={filtered ? reset : undefined}>
          <SearchBox label="Search by name" placeholder="Name of the mother" value={values.q} onChange={(q) => set({ q })} />
          <FilterSelect label="Status" value={values.status} onChange={(status) => set({ status })} choices={labels.options(labels.pregnancyStatus)} />
          {isAdmin && <FilterSelect label="Facility" value={values.facility} onChange={(facility) => set({ facility })} choices={[{ value: '', label: 'All' }, ...facilities]} />}
        </Toolbar>
        {isLoadingError ? <div className="p-5"><ErrorState error={error} onRetry={() => void refetch()} /></div>
          : isPending ? <LoadingRows />
          : data.rows.length === 0 ? <EmptyState title="No pregnancies found">{filtered ? 'Try different filters.' : 'Pregnancy dates are added when a mother is registered, or later on her page.'}</EmptyState>
          : (
            <>
              <DataTable
                caption="Pregnancies" rows={data.rows} rowKey={(row) => row.id} columns={columns} sort={values.sort} onSort={(sort) => set({ sort })} fetching={isPlaceholderData}
                compact={(row) => (
                  <Link to={`/mothers/${row.mother.id}`} className="block">
                    <span className="block font-semibold text-accent">{row.mother.full_name}</span>
                    <span className="block text-[0.9375rem]">Due {formatDate(row.due_date)}{row.status === 'active' && ` (${dueInText(row.due_date)})`}</span>
                    {row.status === 'active' && <span className="block text-[0.9375rem] text-muted">{gestationText(row.due_date)} today</span>}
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
