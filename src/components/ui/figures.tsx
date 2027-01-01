import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { formatNumber } from '@/lib/format'

export interface Figure {
  label: string
  value: number
  /** Where the records behind the number are listed. */
  to?: string
  note?: ReactNode
  /** Draws attention when the number is not zero. */
  alert?: boolean
}

/** A group of key figures that belong together, separated by fine lines instead of boxes. */
export function Figures({ title, note, items, fading }: { title: string; note?: string; items: Figure[]; fading?: boolean }) {
  return (
    <section className={`px-4 py-4 transition-opacity sm:px-5 ${fading ? 'opacity-60' : ''}`}>
      <h2 className="text-[1rem]">{title}{note && <span className="font-normal text-muted">, {note}</span>}</h2>
      <dl className={`mt-2 grid gap-x-4 gap-y-3 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none ${items.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {items.map(({ label, value, to, note: detail, alert }) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="leading-5 text-muted">
              {to ? <Link to={to} className="underline-offset-3 hover:text-ink hover:underline">{label}</Link> : label}
              {detail && <span className="block text-[0.9375rem]">{detail}</span>}
            </dt>
            <dd className={`text-[1.75rem] leading-9 font-semibold ${alert && value > 0 ? 'text-bad' : 'text-ink'}`}>{formatNumber(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
