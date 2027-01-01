import { type ComponentProps, type ReactNode, useId } from 'react'

interface FieldShell {
  label: string
  hint?: ReactNode
  error?: string
  optional?: boolean
  className?: string
}

function Shell({ id, label, hint, error, optional, className = '', children }: FieldShell & { id: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block font-semibold text-ink">
        {label}
        {optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-[0.9375rem] text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1 text-[0.9375rem] font-medium text-bad">{error}</p>}
    </div>
  )
}

const described = (id: string, { hint, error }: FieldShell) => ({
  id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined,
})

// "ref" is an ordinary prop in React 19, so these work directly with register() of React Hook Form.

export function TextField({ label, hint, error, optional, className, ...input }: FieldShell & ComponentProps<'input'>) {
  const id = useId()
  const shell = { label, hint, error, optional, className }
  return <Shell id={id} {...shell}><input className="field" {...described(id, shell)} {...input} /></Shell>
}

export function TextArea({ label, hint, error, optional, className, ...input }: FieldShell & ComponentProps<'textarea'>) {
  const id = useId()
  const shell = { label, hint, error, optional, className }
  return <Shell id={id} {...shell}><textarea className="field" rows={3} {...described(id, shell)} {...input} /></Shell>
}

export interface Option {
  value: string
  label: string
  disabled?: boolean
}

export function SelectField({ label, hint, error, optional, className, choices, placeholder, ...input }:
  FieldShell & { choices: Option[]; placeholder?: string } & ComponentProps<'select'>) {
  const id = useId()
  const shell = { label, hint, error, optional, className }
  return (
    <Shell id={id} {...shell}>
      <select className="field" {...described(id, shell)} {...input}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {choices.map((choice) => <option key={choice.value} value={choice.value} disabled={choice.disabled}>{choice.label}</option>)}
      </select>
    </Shell>
  )
}

/** A question with a few possible answers, all visible at once. */
export function ChoiceField({ legend, hint, error, choices, inline, ...input }: {
  legend: string
  hint?: ReactNode
  error?: string
  inline?: boolean
  choices: (Option & { description?: string })[]
} & Omit<ComponentProps<'input'>, 'value' | 'type'>) {
  const id = useId()
  return (
    <fieldset aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}>
      <legend className="mb-1 font-semibold text-ink">{legend}</legend>
      {hint && <p id={`${id}-hint`} className="mb-2 text-[0.9375rem] text-muted">{hint}</p>}
      <div className={`flex gap-2 ${inline ? 'flex-wrap' : 'flex-col'}`}>
        {choices.map((choice) => (
          <label key={choice.value} className="flex cursor-pointer items-start gap-3 rounded-md border border-line bg-white px-3 py-2 has-checked:border-accent has-checked:bg-accent-soft hover:border-edge">
            <input type="radio" className="mt-1 size-4 shrink-0 accent-accent" {...input} value={choice.value} />
            <span>
              <span className="font-medium text-ink">{choice.label}</span>
              {choice.description && <span className="block text-[0.9375rem] text-muted">{choice.description}</span>}
            </span>
          </label>
        ))}
      </div>
      {error && <p id={`${id}-error`} className="mt-1 text-[0.9375rem] font-medium text-bad">{error}</p>}
    </fieldset>
  )
}

export function CheckField({ label, hint, ...input }: { label: string; hint?: ReactNode } & ComponentProps<'input'>) {
  const id = useId()
  return (
    <div className="flex items-start gap-3">
      <input type="checkbox" id={id} aria-describedby={hint ? `${id}-hint` : undefined} className="mt-1 size-4.5 shrink-0 accent-accent" {...input} />
      <div>
        <label htmlFor={id} className="font-semibold text-ink">{label}</label>
        {hint && <p id={`${id}-hint`} className="text-[0.9375rem] text-muted">{hint}</p>}
      </div>
    </div>
  )
}
