import { type ComponentProps, useRef } from 'react'
import type { ContentCategory, Language } from '@shared/domain.ts'
import { countSegments, toSmsText } from '@shared/sms/encoding.ts'
import { allowedTokens, facilityValues, renderTemplate, visitValues } from '@shared/sms/templates.ts'
import { TextArea } from '@/components/ui/field'
import { useProfile } from '@/features/auth/session'
import { useFacilities } from '@/features/facilities/api'
import { toSmsFacility } from '@/features/facilities/sms-facility'
import { plural, TIME_ZONE } from '@/lib/format'

const EXAMPLE_VISIT = new Date('2027-01-06T09:00:00+03:00')

/** The text field for a message, with its length, the placeholders and a preview. */
export function TemplateBody({ value, onText, category, language, error, disabled, ...field }: {
  value: string
  onText: (text: string) => void
  category: ContentCategory
  language: Language
  error?: string
} & ComponentProps<'textarea'>) {
  const wrapper = useRef<HTMLDivElement>(null)
  const profile = useProfile()
  const { data: facilities = [] } = useFacilities()
  const example = facilities.find(({ id }) => id === profile.facilityId) ?? facilities.find(({ status, phone }) => status === 'active' && phone)

  const insert = (token: string) => {
    const area = wrapper.current?.querySelector('textarea')
    const [start, end] = [area?.selectionStart ?? value.length, area?.selectionEnd ?? value.length]
    onText(`${value.slice(0, start)}{${token}}${value.slice(end)}`)
    requestAnimationFrame(() => {
      area?.focus()
      area?.setSelectionRange(start + token.length + 2, start + token.length + 2)
    })
  }

  const text = toSmsText(value)
  const preview = example ? renderTemplate(text, { ...facilityValues(toSmsFacility(example), language), ...visitValues(EXAMPLE_VISIT, language, TIME_ZONE) }) : null
  return (
    <div ref={wrapper} className="space-y-3">
      <TextArea label="Text" rows={6} lang={language} spellCheck={language === 'en'} disabled={disabled} value={value} onChange={(event) => onText(event.target.value)} error={error} {...field} />
      {!disabled && (
        <div className="flex flex-wrap items-center gap-1.5 text-[0.9375rem]">
          <span className="text-muted">Insert</span>
          {allowedTokens(category).map((token) => (
            <button key={token} type="button" onClick={() => insert(token)} className="min-h-8 rounded-md border border-line bg-white px-2 text-ink hover:border-edge hover:bg-sunken">
              {token.replace('_', ' ')}
            </button>
          ))}
        </div>
      )}
      {preview && (
        <div>
          <p className="mb-1 text-[0.9375rem] text-muted">Preview with {example?.name}</p>
          <p className="rounded-lg rounded-br-none bg-accent-soft px-3.5 py-2 break-words whitespace-pre-line text-ink" lang={language}>{preview}</p>
          <p className="mt-1 text-[0.9375rem] text-muted">{plural(preview.length, 'character')}, {plural(countSegments(preview), 'SMS part')}</p>
        </div>
      )}
    </div>
  )
}
