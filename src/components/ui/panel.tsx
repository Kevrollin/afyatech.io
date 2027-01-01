import type { ReactNode } from 'react'

/** A white sheet on the page. Used for lists and groups of fields. */
export function Panel({ title, description, action, children, padded = true, className = '' }: {
  title?: string
  description?: ReactNode
  action?: ReactNode
  children: ReactNode
  padded?: boolean
  className?: string
}) {
  return (
    <section className={`rounded-lg border border-line bg-white shadow-panel ${className}`}>
      {title && (
        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-[1.0625rem] leading-7">{title}</h2>
            {description && <p className="text-[0.9375rem] text-muted">{description}</p>}
          </div>
          {action && <div className="-my-1 flex min-h-9 items-center">{action}</div>}
        </header>
      )}
      <div className={padded ? 'px-4 py-4 sm:px-5' : ''}>{children}</div>
    </section>
  )
}

/** Label and value pairs, such as the details of a person. */
export function Details({ items, columns }: { items: [label: string, value: ReactNode][]; columns?: 'two' | 'two-on-tablets' }) {
  return (
    <dl className={`grid gap-x-8 gap-y-3 ${columns === 'two' ? 'sm:grid-cols-2' : columns === 'two-on-tablets' ? 'md:max-lg:grid-cols-2' : ''}`}>
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[0.9375rem] text-muted">{label}</dt>
          <dd className="break-words text-ink">{value ?? <span className="text-muted">Not recorded</span>}</dd>
        </div>
      ))}
    </dl>
  )
}
