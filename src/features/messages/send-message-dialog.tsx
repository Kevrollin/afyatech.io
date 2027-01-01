import { useState } from 'react'
import { countSegments } from '@shared/sms/encoding.ts'
import { facilityValues, renderTemplate } from '@shared/sms/templates.ts'
import { Button } from '@/components/ui/button'
import { Actions, Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, LoadingPage, Notice } from '@/components/ui/feedback'
import { SelectField } from '@/components/ui/field'
import { useToast } from '@/components/ui/use-toast'
import { useContent } from '@/features/content/api'
import { useFacilities } from '@/features/facilities/api'
import { toSmsFacility } from '@/features/facilities/sms-facility'
import { AppError, errorMessage } from '@/lib/errors'
import { plural } from '@/lib/format'
import * as labels from '@/lib/labels'
import type { Enums } from '@/lib/supabase'
import { useSendTemplate } from './api'

/** Sends one approved text to one mother. There is no free text, so nothing unreviewed can go out. */
export function SendMessageDialog({ mother, onClose }: {
  mother: { id: string; full_name: string; facility_id: string; preferred_language: Enums['language_code']; consent_status: Enums['consent_status'] }
  onClose: () => void
}) {
  const toast = useToast()
  const content = useContent()
  const facilities = useFacilities()
  const send = useSendTemplate()
  const [templateId, setTemplateId] = useState('')
  const language = mother.preferred_language

  const choices = (content.data ?? []).flatMap((item) => {
    const version = item.versions[language]
    return version?.is_published && item.category !== 'appointment_reminder' ? [version] : []
  })
  const template = choices.find((choice) => choice.id === templateId)
  const facility = facilities.data?.find(({ id }) => id === mother.facility_id)
  const text = template && facility ? renderTemplate(template.body, facilityValues(toSmsFacility(facility), language)) : null

  const submit = () => send.mutateAsync({ motherId: mother.id, templateId }).then(({ status, error }) => {
    if (error) throw new AppError(`${labels.messageStatus[status].label}: ${error}`)
    toast.success(status === 'simulated' ? 'Simulated. No SMS left the system.' : `${labels.messageStatus[status].label}.`)
    onClose()
  })
  const [problem, setProblem] = useState<string>()

  return (
    <Dialog title="Send message" onClose={onClose}>
      {content.isLoadingError ? <ErrorState error={content.error} onRetry={() => void content.refetch()} />
        : facilities.isLoadingError ? <ErrorState error={facilities.error} onRetry={() => void facilities.refetch()} />
        : content.isPending || facilities.isPending ? <LoadingPage />
        : choices.length === 0 ? <EmptyState title={`No published content in ${labels.language[language]}`}>Only published health content can be sent.</EmptyState>
        : (
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); setProblem(undefined); submit().catch((error: unknown) => setProblem(errorMessage(error))) }}>
            <p>To <strong className="text-ink">{mother.full_name}</strong>, in {labels.language[language]}. Only published health content can be sent.</p>
            <SelectField
              label="Message" placeholder="Choose a message" value={templateId} onChange={(event) => { setTemplateId(event.target.value); setProblem(undefined) }}
              choices={choices.map(({ id, title, category }) => ({ value: id, label: `${title} (${labels.contentCategory[category].toLowerCase()})` }))}
            />
            {template && (text ? (
              <div>
                <p className="mb-1 font-semibold text-ink">Preview</p>
                <p className="rounded-lg rounded-br-none bg-accent-soft px-3.5 py-2 whitespace-pre-line text-ink" lang={language}>{text}</p>
                <p className="mt-1 text-[0.9375rem] text-muted">
                  {plural(text.length, 'character')}, {plural(countSegments(text), 'SMS part')}.
                  {template.review_status === 'demo_approved' && ' For demonstration only: this text has not had a clinical review.'}
                </p>
              </div>
            ) : <Notice tone="warn">The facility record lacks a detail that this message needs, such as the phone number.</Notice>)}
            {mother.consent_status !== 'opted_in' && !problem && (
              <Notice tone="warn">Her consent status is &ldquo;{labels.consentStatus[mother.consent_status].label.toLowerCase()}&rdquo;. The system will block this message and record the attempt.</Notice>
            )}
            {problem && <Notice tone="bad" title="The message was not sent">{problem}</Notice>}
            <Actions>
              <Button onClick={onClose}>{problem ? 'Close' : 'Cancel'}</Button>
              <Button type="submit" variant="primary" disabled={!text} busy={send.isPending}>Send message</Button>
            </Actions>
          </form>
        )}
    </Dialog>
  )
}
