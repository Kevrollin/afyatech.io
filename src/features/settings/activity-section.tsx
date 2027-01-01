import { Link } from 'react-router'
import { type Column, DataTable, Pagination } from '@/components/ui/data-table'
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/feedback'
import { Panel } from '@/components/ui/panel'
import { FilterSelect, Toolbar } from '@/components/ui/toolbar'
import { type Activity, PAGE_SIZE, useActivity } from '@/features/activity/api'
import { activityText, ENTITIES } from '@/features/activity/activity-text'
import { useFacilities } from '@/features/facilities/api'
import { formatDateTime } from '@/lib/format'
import { useListState } from '@/lib/hooks'
import * as labels from '@/lib/labels'

export function ActivitySection() {
  const { data: facilities = [] } = useFacilities()
  const { values, page, set, filtered, reset } = useListState({ entity: '', facility: '' })
  const { data, error, isLoadingError, isPlaceholderData, refetch } = useActivity({ ...values, page })
  const mother = (row: Activity) => row.mother && <Link to={`/mothers/${row.mother.id}`} className="link">{row.mother.full_name}</Link>
  const columns: Column<Activity>[] = [
    { header: 'When', cell: (row) => <span className="whitespace-nowrap">{formatDateTime(row.created_at)}</span> },
    { header: 'Who', cell: (row) => <><span className="block text-ink">{row.actor_name}</span>{row.actor_role && <span className="block text-[0.9375rem] text-muted">{labels.role[row.actor_role]}</span>}</> },
    { header: 'What', cell: activityText },
    { header: 'Mother', from: 'lg', cell: mother },
    { header: 'Facility', from: 'lg', cell: (row) => row.facility?.name },
  ]
  return (
    <Panel title="Activity log" description="Who changed what, and when. Entries cannot be edited or deleted." padded={false}>
      <Toolbar onReset={filtered ? reset : undefined}>
        <FilterSelect label="Area" value={values.entity} onChange={(entity) => set({ entity })} choices={[{ value: '', label: 'All' }, ...labels.options(ENTITIES)]} />
        <FilterSelect label="Facility" value={values.facility} onChange={(facility) => set({ facility })} choices={[{ value: '', label: 'All' }, ...facilities.map(({ id, name }) => ({ value: id, label: name }))]} />
      </Toolbar>
      {isLoadingError ? <div className="p-5"><ErrorState error={error} onRetry={() => void refetch()} /></div> : !data ? <LoadingRows />
        : data.rows.length === 0 ? <EmptyState title="No entries">Nothing matches these filters.</EmptyState> : (
          <>
            <DataTable
              caption="Activity log" rows={data.rows} rowKey={(row) => String(row.id)} columns={columns} fetching={isPlaceholderData}
              compact={(row) => (
                <>
                  <p>{activityText(row)}{row.mother && <>, {mother(row)}</>}</p>
                  <p className="text-[0.9375rem] text-muted">{row.actor_name}, {formatDateTime(row.created_at)}</p>
                </>
              )}
            />
            <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={(next) => set({ page: String(next) })} />
          </>
        )}
    </Panel>
  )
}
