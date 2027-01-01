import { Search, X } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { useChosenTab, useDebounced } from '@/lib/hooks'
import type { Option } from './field'

/** Search and filters above a list, in one row that wraps on small screens. */
export function Toolbar({ children, onReset }: { children: ReactNode; onReset?: () => void }) {
  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3 sm:px-5">
      {children}
      {onReset && (
        <button type="button" onClick={onReset} className="link inline-flex min-h-10.5 items-center gap-1">
          <X className="size-4" aria-hidden />Clear filters
        </button>
      )}
    </div>
  )
}

export function SearchBox({ value, onChange, label, placeholder }: { value: string; onChange: (value: string) => void; label: string; placeholder: string }) {
  const [text, setText] = useState(value)
  const [shown, setShown] = useState(value)
  // The filter was changed from outside, for example with "Clear filters".
  if (value !== shown) {
    setShown(value)
    setText(value)
  }
  const settled = useDebounced(text)
  useEffect(() => {
    if (settled === text && settled !== value) {
      onChange(settled)
    }
    // Only a finished input may trigger a search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled])
  return (
    <div className="relative min-w-0 basis-full sm:max-w-xs sm:flex-1 sm:basis-56">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input type="search" aria-label={label} placeholder={placeholder} value={text} onChange={(event) => setText(event.target.value)} className="field pl-9" />
    </div>
  )
}

export function FilterSelect({ label, value, onChange, choices }: { label: string; value: string; onChange: (value: string) => void; choices: Option[] }) {
  return (
    <label className="min-w-0 flex-1 basis-36 sm:max-w-52">
      <span className="mb-0.5 block text-[0.875rem] text-muted">{label}</span>
      <select className="field" value={value} onChange={(event) => onChange(event.target.value)}>
        {choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
      </select>
    </label>
  )
}

export function FilterDate({ label, value, onChange, min, max }: { label: string; value: string; onChange: (value: string) => void; min?: string; max?: string }) {
  return (
    <label className="min-w-0 flex-1 basis-36 sm:max-w-44">
      <span className="mb-0.5 block text-[0.875rem] text-muted">{label}</span>
      <input type="date" className="field" value={value} min={min} max={max} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

/** Views of the same list, for example Upcoming and Past. */
export function ViewTabs({ label, value, onChange, choices }: { label: string; value: string; onChange: (value: string) => void; choices: (Option & { count?: number })[] }) {
  const row = useChosenTab(value)
  return (
    <div ref={row} className="relative overflow-x-auto border-b border-line">
      <div role="group" aria-label={label} className="flex min-w-max gap-1 px-2 sm:px-3">
        {choices.map((choice) => (
          <button
            key={choice.value} type="button" aria-pressed={choice.value === value} onClick={() => onChange(choice.value)}
            className="-mb-px border-b-2 border-transparent px-2.5 py-3 font-medium text-muted -outline-offset-2 hover:text-ink aria-pressed:border-accent aria-pressed:text-ink"
          >
            {choice.label}
            {choice.count !== undefined && choice.count > 0 && <span className="ml-1.5 rounded-full bg-sunken px-1.5 py-px text-[0.875rem] tabular-nums">{choice.count}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
