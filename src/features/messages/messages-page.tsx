import { Smartphone } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { formatPhone } from '@shared/phone.ts'
import { PageHeader } from '@/components/layout/page-header'
import { ButtonLink } from '@/components/ui/button'
import { type Column, DataTable, Pagination } from '@/components/ui/data-table'
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/feedback'
import { Panel } from '@/components/ui/panel'
import { FilterDate, FilterSelect, SearchBox, Toolbar, ViewTabs } from '@/components/ui/toolbar'
import { formatWhen } from '@/lib/format'
import { useListState } from '@/lib/hooks'
import * as labels from '@/lib/labels'
import { type MessageRow, PAGE_SIZE, useMessages } from './api'
import { MessageDetails } from './message-details'
import { Direction, MessageStatus } from './message-marks'

const DEFAULTS = { view: 'all', q: '', status: '', kind: '', from: '', to: '' }

export default function MessagesPage() {
  const { values, page, set } = useListState(DEFAULTS)
  const [params, setParams] = useSearchParams()
  const { data, error, isLoadingError, isPending, isPlaceholderData, refetch } = useMessages(values, page)
  const filtered = Boolean(values.q || values.status || values.kind || values.from || values.to)

  const selected = params.get('message')
  const select = (id: string | null) => setParams((current) => {
    const next = new URLSearchParams(current)
    if (id) next.set('message', id)
    else next.delete('message')
    return next
  })
  const open = (message: MessageRow, className: string) => (
    <button type="button" className={`text-left hover:underline ${className}`} onClick={() => select(message.id)}>
      {message.body ?? 'Text deleted after the retention period'}
    </button>
  )

  const columns: Column<MessageRow>[] = [
    {
      header: 'Contact',
      cell: (row) => (
        <span className="flex gap-2">
          <Direction message={row} />
          <span>
            <span className="block font-medium whitespace-nowrap text-ink">{row.mother?.full_name ?? 'Not registered'}</span>
            <span className="block text-[0.9375rem] whitespace-nowrap text-muted tabular-nums">{formatPhone(row.phone)}</span>
          </span>
        </span>
      ),
    },
    { header: 'Message', cell: (row) => open(row, 'line-clamp-2 max-w-xl text-ink') },
    { header: 'Type', from: 'xl', cell: (row) => row.direction === 'inbound' ? (labels.command[row.command ?? ''] ?? 'Message') : labels.messageKind[row.kind] },
    { header: 'Status', cell: (row) => <MessageStatus message={row} /> },
    { header: 'Time', cell: (row) => <span className="whitespace-nowrap">{formatWhen(row.created_at)}</span> },
  ]

  return (
    <>
      <PageHeader title="SMS Centre" description="Every message that came in or went out, with its real status." actions={<ButtonLink to="/simulator" icon={Smartphone}>Open simulator</ButtonLink>} />
      <Panel padded={false}>
        <ViewTabs
          label="Which messages" value={values.view} onChange={(view) => set({ view })}
          choices={[{ value: 'all', label: 'All' }, { value: 'inbox', label: 'Inbox' }, { value: 'sent', label: 'Sent' }, { value: 'problems', label: 'Not delivered' }]}
        />
        <Toolbar onReset={filtered ? () => set({ q: '', status: '', kind: '', from: '', to: '' }) : undefined}>
          <SearchBox label="Search messages" placeholder="Name or phone number" value={values.q} onChange={(q) => set({ q })} />
          <FilterSelect label="Status" value={values.status} onChange={(status) => set({ status })} choices={[{ value: '', label: 'All' }, ...labels.options(labels.messageStatus)]} />
          <FilterSelect label="Type" value={values.kind} onChange={(kind) => set({ kind })} choices={[{ value: '', label: 'All' }, ...labels.options(labels.messageKind)]} />
          <FilterDate label="From" value={values.from} max={values.to || undefined} onChange={(from) => set({ from })} />
          <FilterDate label="To" value={values.to} min={values.from || undefined} onChange={(to) => set({ to })} />
        </Toolbar>
        {isLoadingError ? <div className="p-5"><ErrorState error={error} onRetry={() => void refetch()} /></div>
          : isPending ? <LoadingRows />
          : data.rows.length === 0 ? (
            filtered || values.view !== 'all'
              ? <EmptyState title="No messages here">Nothing matches this view and these filters.</EmptyState>
              : <EmptyState title="No messages yet" action={<ButtonLink to="/simulator" variant="primary" icon={Smartphone}>Open simulator</ButtonLink>}>Send the first one with the simulator.</EmptyState>
          ) : (
            <>
              <DataTable
                caption="Messages" rows={data.rows} rowKey={(row) => row.id} columns={columns} fetching={isPlaceholderData}
                compact={(row) => (
                  <div className="flex gap-2">
                    <Direction message={row} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-baseline justify-between gap-3">
                        <span className="truncate font-semibold text-ink">{row.mother?.full_name ?? formatPhone(row.phone)}</span>
                        <span className="text-[0.875rem] whitespace-nowrap text-muted">{formatWhen(row.created_at)}</span>
                      </p>
                      {open(row, 'mt-0.5 line-clamp-2')}
                      <p className="mt-1 text-[0.9375rem]"><MessageStatus message={row} /></p>
                    </div>
                  </div>
                )}
              />
              <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={(next) => set({ page: String(next) })} />
            </>
          )}
      </Panel>
      {selected && <MessageDetails key={selected} id={selected} onClose={() => select(null)} />}
    </>
  )
}
