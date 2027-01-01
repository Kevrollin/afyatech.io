import { useId, useRef, useState } from 'react'
import { formatPhone } from '@shared/phone.ts'
import { useDebounced } from '@/lib/hooks'
import { type MotherChoice, useMotherSearch } from './api'

/** Finds a mother by name or phone number. Works with the keyboard and with screen readers. */
export function MotherPicker({ label, value, onChange, error, hint }: {
  label: string
  value: MotherChoice | null
  onChange: (mother: MotherChoice | null) => void
  error?: string
  hint?: string
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const search = useMotherSearch(useDebounced(text, 200), open)
  const choices = search.data ?? []

  const choose = (mother: MotherChoice) => {
    onChange(mother)
    setText('')
    setOpen(false)
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold text-ink">{label}</label>
      <div className="relative">
        <input
          ref={input} id={id} className="field" role="combobox" autoComplete="off"
          aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={open && choices[active] ? `${id}-${active}` : undefined}
          aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          placeholder="Search by name or phone number"
          value={open ? text : value ? `${value.full_name}, ${formatPhone(value.phone)}` : text}
          onFocus={() => { setOpen(true); setActive(0) }}
          onBlur={() => setOpen(false)}
          onChange={(event) => { setText(event.target.value); setOpen(true); setActive(0) }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              setOpen(true)
              setActive((index) => (choices.length ? (index + (event.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length : 0))
            } else if (event.key === 'Enter' && open) {
              event.preventDefault()
              if (choices[active]) choose(choices[active])
            } else if (event.key === 'Escape' && open) {
              // Closes the list, not the dialog around it.
              event.preventDefault()
              event.stopPropagation()
              setOpen(false)
            }
          }}
        />
        {open && (
          <ul id={`${id}-list`} role="listbox" aria-label={label} className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-md border border-line bg-white py-1 shadow-float">
            {choices.map((mother, index) => (
              <li
                key={mother.id} id={`${id}-${index}`} role="option" aria-selected={index === active}
                // Before the field loses the focus, which would close the list.
                onPointerDown={(event) => { event.preventDefault(); choose(mother); input.current?.blur() }}
                onPointerEnter={() => setActive(index)}
                className="cursor-pointer px-3 py-2 aria-selected:bg-accent-soft"
              >
                <span className="block font-medium text-ink">{mother.full_name}</span>
                <span className="block text-[0.9375rem] text-muted">{formatPhone(mother.phone)}, {mother.facility?.name}</span>
              </li>
            ))}
            {!choices.length && <li className="px-3 py-2 text-muted">{search.isFetching ? 'Searching…' : search.isError ? 'The search did not work. Please try again.' : 'No active record found.'}</li>}
          </ul>
        )}
      </div>
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-[0.9375rem] text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1 text-[0.9375rem] font-medium text-bad">{error}</p>}
    </div>
  )
}
