import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toSmsText } from '@shared/sms/encoding.ts'
import { PageHeader } from '@/components/layout/page-header'
import { Button, ButtonLink } from '@/components/ui/button'
import { Actions } from '@/components/ui/dialog'
import { EmptyState, ErrorState, LoadingPage, Notice } from '@/components/ui/feedback'
import { SelectField, TextField } from '@/components/ui/field'
import { Panel } from '@/components/ui/panel'
import { useToast } from '@/components/ui/use-toast'
import { randomText } from '@/lib/browser'
import { errorMessage } from '@/lib/errors'
import * as labels from '@/lib/labels'
import type { Enums } from '@/lib/supabase'
import { type ContentItem, useContent, useSaveTemplate } from './api'
import { bodyProblem } from './body-problem'
import { TemplateBody } from './template-body'
import { TemplateEditor } from './template-editor'

const BACK = { to: '/content', label: 'Health content' }
const LANGUAGES = ['en', 'sw'] as const

export default function ContentEditorPage() {
  const { key } = useParams()
  const { data, error, isLoadingError, isPending, refetch } = useContent()
  if (key === 'new') return <NewContent />
  if (isLoadingError) return <><PageHeader title="Health content" back={BACK} /><ErrorState error={error} onRetry={() => void refetch()} /></>
  if (isPending) return <LoadingPage />
  const item = data.find((candidate) => candidate.key === key)
  if (!item) {
    return (
      <>
        <PageHeader title="Health content" back={BACK} />
        <Panel><EmptyState title="This text was not found" action={<ButtonLink to="/content">All content</ButtonLink>} /></Panel>
      </>
    )
  }
  return (
    <>
      <PageHeader title={item.versions.en?.title ?? item.title} back={BACK} description={labels.contentCategory[item.category]} />
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        {LANGUAGES.map((language) => {
          const template = item.versions[language]
          // A new key after each save, so that the form starts again from what the database holds.
          return template
            ? <TemplateEditor key={`${template.id}:${template.updated_at}`} template={template} />
            : <MissingVersion key={language} item={item} language={language} />
        })}
      </div>
    </>
  )
}

function useDraft(category: Enums['content_category']) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const empty = !title.trim() && !body.trim()
  return {
    title, setTitle, body, setBody, empty,
    titleProblem: title.trim().length < 2 ? 'Enter a title.' : null,
    bodyProblem: bodyProblem(body, category),
  }
}

function MissingVersion({ item, language }: { item: ContentItem; language: Enums['language_code'] }) {
  const draft = useDraft(item.category)
  const save = useSaveTemplate()
  const toast = useToast()
  const [tried, setTried] = useState(false)
  const other = Object.values(item.versions)[0]
  const submit = () => {
    setTried(true)
    if (draft.titleProblem || draft.bodyProblem) return
    save.mutateAsync({ values: [{ key: item.key, category: item.category, language, title: draft.title.trim(), body: toSmsText(draft.body), sort_order: other?.sort_order }] })
      .then(() => toast.success('The draft is saved.'), () => undefined)
  }
  return (
    <Panel title={labels.language[language]} description="This version has not been written yet.">
      <div className="space-y-4">
        <TextField label="Title" value={draft.title} onChange={(event) => draft.setTitle(event.target.value)} error={tried ? draft.titleProblem ?? undefined : undefined} />
        <TemplateBody value={draft.body} onText={draft.setBody} category={item.category} language={language} error={tried ? draft.bodyProblem ?? undefined : undefined} />
        {save.isError && <Notice tone="bad">{errorMessage(save.error)}</Notice>}
        <Button variant="primary" busy={save.isPending} onClick={submit}>Save draft</Button>
      </div>
    </Panel>
  )
}

/** "Eating well in pregnancy" becomes "eating_well_in_pregnancy_k3f9": readable in the address and unique. */
function newKey(title: string): string {
  const words = title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50)
  return `${words || 'message'}_${randomText(4)}`
}

function NewContent() {
  const [category, setCategory] = useState<Enums['content_category']>('pregnancy_education')
  const drafts = { en: useDraft(category), sw: useDraft(category) }
  const [tried, setTried] = useState(false)
  const save = useSaveTemplate()
  const toast = useToast()
  const navigate = useNavigate()
  const written = LANGUAGES.filter((language) => !drafts[language].empty)

  const submit = () => {
    setTried(true)
    if (!written.length || written.some((language) => drafts[language].titleProblem || drafts[language].bodyProblem)) return
    const key = newKey(drafts[written[0]!].title)
    save.mutateAsync({ values: written.map((language) => ({ key, category, language, title: drafts[language].title.trim(), body: toSmsText(drafts[language].body) })) })
      .then(() => { toast.success('The draft is saved. Submit it for review when it is ready.'); void navigate(`/content/${key}`, { replace: true }) }, () => undefined)
  }

  return (
    <>
      <PageHeader title="New message" back={BACK} description="Drafts are not sent to anyone. Each language is reviewed on its own." />
      <form onSubmit={(event) => { event.preventDefault(); submit() }} noValidate className="space-y-5">
        <Panel>
          <SelectField
            className="max-w-md" label="Category" value={category} onChange={(event) => setCategory(event.target.value as Enums['content_category'])} choices={labels.options(labels.contentCategory)}
            hint="Option 2 of the SMS menu sends antenatal care, pregnancy education and wellbeing. Option 3 sends warning signs and referral information."
          />
        </Panel>
        <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
          {LANGUAGES.map((language) => {
            const draft = drafts[language]
            const check = tried && (!draft.empty || !written.length)
            return (
              <Panel key={language} title={labels.language[language]}>
                <div className="space-y-4">
                  <TextField label="Title" hint="For staff only. It is not part of the SMS." value={draft.title} onChange={(event) => draft.setTitle(event.target.value)} error={check ? draft.titleProblem ?? undefined : undefined} />
                  <TemplateBody value={draft.body} onText={draft.setBody} category={category} language={language} error={check ? draft.bodyProblem ?? undefined : undefined} />
                </div>
              </Panel>
            )
          })}
        </div>
        {save.isError && <Notice tone="bad">{errorMessage(save.error)}</Notice>}
        <Actions>
          <ButtonLink to="/content">Cancel</ButtonLink>
          <Button type="submit" variant="primary" busy={save.isPending}>Save draft</Button>
        </Actions>
      </form>
    </>
  )
}
