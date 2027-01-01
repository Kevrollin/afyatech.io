import { countSegments, toSmsText } from '@shared/sms/encoding.ts'
import { facilityReply } from '@shared/sms/engine.ts'
import { ErrorState, LoadingPage } from '@/components/ui/feedback'
import { useContent } from '@/features/content/api'
import { plural } from '@/lib/format'
import { language as languageLabel } from '@/lib/labels'
import { toSmsFacility } from './sms-facility'

/** Exactly what a mother receives after choosing option 4, worked out by the same code as the real answer. */
export function FacilitySmsPreview({ facility }: { facility: Parameters<typeof toSmsFacility>[0] }) {
  const { data: content, error, refetch } = useContent()
  return (
    <div className="space-y-4">
      <h3 className="text-[1rem]">What mothers receive</h3>
      {!content ? (error ? <ErrorState error={error} onRetry={() => void refetch()} /> : <LoadingPage />) : (['en', 'sw'] as const).map((language) => {
        const templates = content.flatMap((item) => {
          const version = item.category === 'facility_information' ? item.versions[language] : undefined
          return version?.is_published ? [version] : []
        })
        const text = toSmsText(facilityReply(toSmsFacility(facility), templates, language).text)
        return (
          <div key={language}>
            <p className="rounded-lg rounded-br-none bg-accent-soft px-3.5 py-2 break-words whitespace-pre-line text-ink" lang={language}>{text}</p>
            <p className="mt-1 text-[0.9375rem] text-muted">{languageLabel[language]}, {plural(countSegments(text), 'SMS part')}</p>
          </div>
        )
      })}
    </div>
  )
}
