import { type ReactNode, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/panel'
import { formatNumber } from '@/lib/format'
import { type Series, Swatch, TimeChart, type TimePoint } from './time-chart'

/** A chart over time with its legend, and the same numbers as a table on request. */
export function TimePanel({ title, description, points, series, kind, period, empty }: {
  title: string
  description?: ReactNode
  points: TimePoint[]
  series: Series[]
  kind: 'line' | 'column'
  /** Heading of the first column of the table: Day or Week. */
  period: string
  empty: string
}) {
  const [table, setTable] = useState(false)
  const nothing = points.every((point) => point.values.every((value) => value === 0))
  return (
    <Panel
      title={title} description={description}
      action={!nothing && <Button size="sm" variant="quiet" className="-mr-3" aria-pressed={table} onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</Button>}
    >
      {nothing ? <p className="grid min-h-40 place-items-center text-muted">{empty}</p> : table ? (
        <div className="relative max-h-72 overflow-y-auto" tabIndex={0} role="region" aria-label={title}>
          <table className="w-full text-left">
            <thead>
              <tr className="sticky top-0 border-b border-line bg-white text-[0.9375rem] text-muted">
                <th scope="col" className="py-1.5 font-semibold">{period}</th>
                {series.map(({ name }) => <th key={name} scope="col" className="py-1.5 pl-4 text-right font-semibold">{name}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {points.map((point, index) => (
                <tr key={index}>
                  <th scope="row" className="py-1.5 font-normal">{point.title}</th>
                  {point.values.map((value, i) => <td key={series[i]!.name} className="py-1.5 pl-4 text-right tabular-nums">{formatNumber(value)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {series.length > 1 && (
            <ul className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.9375rem]">
              {series.map((entry) => <li key={entry.name} className="flex items-center gap-2"><Swatch color={entry.color} kind={kind} />{entry.name}</li>)}
            </ul>
          )}
          <TimeChart points={points} series={series} kind={kind} label={title} />
        </>
      )}
    </Panel>
  )
}

/** A distribution as ranked bars. Every bar carries its number, so it can be read without the chart. */
export function BarPanel({ title, description, rows, empty }: { title: string; description?: ReactNode; rows: { label: string; value: number }[]; empty: string }) {
  const ranked = rows.filter(({ value }) => value > 0).sort((a, b) => b.value - a.value)
  const total = ranked.reduce((sum, { value }) => sum + value, 0)
  const max = ranked[0]?.value ?? 1
  return (
    <Panel title={title} description={description}>
      {ranked.length === 0 ? <p className="grid min-h-28 place-items-center text-muted">{empty}</p> : (
        <table className="w-full">
          <thead className="sr-only"><tr><th scope="col">Item</th><th scope="col">Number</th><th scope="col">Share</th></tr></thead>
          <tbody>
            {ranked.map(({ label, value }) => (
              <tr key={label}>
                <th scope="row" className="w-full py-1.5 text-left font-normal">
                  <span className="block leading-5">{label}</span>
                  <span aria-hidden className="mt-1 block h-2.5 rounded-r-[4px] bg-series-1" style={{ width: `max(2px, ${(value / max) * 100}%)` }} />
                </th>
                <td className="py-1.5 pl-4 text-right align-bottom leading-4 font-semibold text-ink tabular-nums">{formatNumber(value)}</td>
                <td className="min-w-14 py-1.5 pl-3 text-right align-bottom text-[0.9375rem] leading-4 text-muted tabular-nums">{Math.round((value / total) * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  )
}
