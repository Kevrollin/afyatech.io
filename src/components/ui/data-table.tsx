import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatNumber } from '@/lib/format'
import { useCompact } from '@/lib/hooks'
import { Button } from './button'

export interface Column<T> {
  header: string
  cell: (row: T) => ReactNode
  /** The name used in the "sort" part of the address. Leave out when the column cannot be sorted. */
  sort?: string
  /** Hide the column until the screen is at least this wide. */
  from?: 'lg' | 'xl'
  align?: 'right'
}

const HIDDEN = { lg: 'max-lg:hidden', xl: 'max-xl:hidden' }

/** A table on tablets and computers. On phones, a list whose rows are drawn by "compact". */
export function DataTable<T>({ caption, rows, rowKey, columns, compact, sort, onSort, fetching }: {
  caption: string
  rows: T[]
  rowKey: (row: T) => string
  columns: Column<T>[]
  compact: (row: T) => ReactNode
  /** For example "name" or "-created" for descending. */
  sort?: string
  onSort?: (sort: string) => void
  fetching?: boolean
}) {
  const isCompact = useCompact()
  const fading = fetching ? 'opacity-60 transition-opacity' : 'transition-opacity'

  if (isCompact) {
    return (
      <ul className={`divide-y divide-line ${fading}`} aria-label={caption}>
        {rows.map((row) => <li key={rowKey(row)} className="px-4 py-3">{compact(row)}</li>)}
      </ul>
    )
  }
  return (
    <div className="overflow-x-auto">
      <table className={`w-full border-collapse text-left ${fading}`}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-[0.9375rem] text-muted">
            {columns.map((column) => {
              const active = column.sort !== undefined && (sort === column.sort || sort === `-${column.sort}`)
              const descending = sort === `-${column.sort}`
              const cellClass = `px-4 py-2.5 font-semibold whitespace-nowrap first:pl-5 last:pr-5 ${column.from ? HIDDEN[column.from] : ''} ${column.align === 'right' ? 'text-right' : ''}`
              if (!column.sort || !onSort) return <th key={column.header} scope="col" className={cellClass}>{column.header}</th>
              return (
                <th key={column.header} scope="col" className={cellClass} aria-sort={active ? (descending ? 'descending' : 'ascending') : 'none'}>
                  <button type="button" className={`inline-flex items-center gap-1 hover:text-ink ${active ? 'text-ink' : ''}`} onClick={() => onSort(active && !descending ? `-${column.sort}` : column.sort!)}>
                    {column.header}
                    {active && (descending ? <ArrowDown className="size-3.5" aria-hidden /> : <ArrowUp className="size-3.5" aria-hidden />)}
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={rowKey(row)} className="hover:bg-paper">
              {columns.map((column) => (
                <td key={column.header} className={`px-4 py-3 align-top first:pl-5 last:pr-5 ${column.from ? HIDDEN[column.from] : ''} ${column.align === 'right' ? 'text-right' : ''}`}>
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  if (total === 0) return null
  const pages = Math.ceil(total / pageSize)
  const first = (page - 1) * pageSize + 1
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
      <p className="text-[0.9375rem] text-muted tabular-nums">
        {formatNumber(first)} to {formatNumber(Math.min(page * pageSize, total))} of {formatNumber(total)}
      </p>
      {pages > 1 && (
        <div className="flex gap-2">
          <Button size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
          <Button size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
            Next<ChevronRight className="size-4" aria-hidden />
          </Button>
        </div>
      )}
    </nav>
  )
}
