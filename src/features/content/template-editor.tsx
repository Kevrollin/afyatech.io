import { useState } from 'react'
import { toSmsText } from '@shared/sms/encoding.ts'
import { Button } from '@/components/ui/button'
import { Actions, ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Notice } from '@/components/ui/feedback'
import { TextArea, TextField } from '@/components/ui/field'
import { Panel } from '@/components/ui/panel'
import { useToast } from '@/components/ui/use-toast'
import { useProfile } from '@/features/auth/session'
import { useSettings } from '@/features/settings/api'
import { errorMessage } from '@/lib/errors'
import { formatDate } from '@/lib/format'
import * as labels from '@/lib/labels'
import type { Tables } from '@/lib/supabase'
import { type Template, useSaveTemplate } from './api'
import { bodyProblem } from './body-problem'
import { ContentStatus } from './content-status'
import { TemplateBody } from './template-body'

type Changes = Tables['message_templates']['Update']

/** One language version of a text, with the steps that the signed-in person may take. */
export function TemplateEditor({ template }: { template: Template }) {
  const { role } = useProfile()
  const { data: settings } = useSettings()
  const toast = useToast()
  const save = useSaveTemplate()
  const [title, setTitle] = useState(template.title)
  const [body, setBody] = useState(template.body)
  const [touched, setTouched] = useState(false)
  const [open, setOpen] = useState<'demo' | 'changes' | 'offline' | null>(null)
  const [note, setNote] = useState('')

  const canApprove = role === 'content_reviewer'
  const canPublish = role !== 'health_worker'
  const locked = template.is_published && !canPublish
  const approved = template.review_status === 'approved' || template.review_status === 'demo_approved'
  const dirty = title !== template.title || body !== template.body
  const titleProblem = title.trim().length < 2 ? 'Enter a title.' : title.trim().length > 120 ? 'At most 120 characters.' : null
  const problem = bodyProblem(body, template.category)

  const run = (values: Changes, text: string) => save.mutateAsync({ id: template.id, values })
    .then(() => { toast.success(text); setOpen(null); setNote('') }, () => undefined)
  const close = () => { setOpen(null); save.reset() }
  const saveDraft = () => {
    setTouched(true)
    if (titleProblem || problem) return
    const text = toSmsText(body)
    setBody(text)
    setTitle(title.trim())
    void run({ title: title.trim(), body: text }, 'The draft is saved.')
  }

  return (
    <Panel title={labels.language[template.language]} action={<ContentStatus version={template} />}>
      <div className="space-y-4">
        {template.review_status === 'changes_requested' && template.review_note && <Notice tone="warn" title="Changes requested">{template.review_note}</Notice>}
        {locked && <Notice>This text is published. Only an administrator or a content reviewer can change it.</Notice>}
        <TextField label="Title" hint="For staff only. It is not part of the SMS." disabled={locked} value={title} onChange={(event) => setTitle(event.target.value)} error={touched ? titleProblem ?? undefined : undefined} />
        <TemplateBody
          value={body} onText={setBody} category={template.category} language={template.language} disabled={locked}
          error={touched || body !== template.body ? problem ?? undefined : undefined} onBlur={() => setTouched(true)}
        />
        {dirty && approved && <Notice tone="warn">Saving withdraws the approval{template.is_published ? ' and takes the text offline' : ''}. The new wording has to be reviewed again.</Notice>}
        {save.isError && !open && <Notice tone="bad">{errorMessage(save.error)}</Notice>}

        <div className="flex flex-wrap gap-2">
          {dirty ? (
            <>
              <Button variant="primary" busy={save.isPending} onClick={saveDraft}>Save draft</Button>
              <Button onClick={() => { setTitle(template.title); setBody(template.body); setTouched(false); save.reset() }}>Undo changes</Button>
            </>
          ) : (
            <>
              {!canApprove && (template.review_status === 'draft' || template.review_status === 'changes_requested') && (
                <Button variant="primary" busy={save.isPending} onClick={() => void run({ review_status: 'pending_review' }, 'Submitted for review.')}>Submit for review</Button>
              )}
              {canApprove && template.review_status !== 'approved' && (
                <Button variant="primary" busy={save.isPending} onClick={() => void run({ review_status: 'approved' }, 'Approved. It can now be published.')}>Approve</Button>
              )}
              {canApprove && (template.review_status === 'pending_review' || approved) && <Button onClick={() => setOpen('changes')}>Request changes</Button>}
              {canPublish && approved && !template.is_published && (
                <Button variant={canApprove && template.review_status !== 'approved' ? 'secondary' : 'primary'} busy={save.isPending} onClick={() => void run({ is_published: true }, 'Published. Mothers can receive it now.')}>Publish</Button>
              )}
              {canPublish && template.is_published && <Button onClick={() => setOpen('offline')}>Take offline</Button>}
              {role === 'admin' && settings?.demo_mode && !approved && <Button variant="quiet" onClick={() => setOpen('demo')}>Allow for demonstration</Button>}
            </>
          )}
        </div>
        {template.reviewed_at && (
          <p className="text-[0.9375rem] text-muted">
            {template.review_status === 'demo_approved' ? 'Allowed for demonstration' : 'Reviewed'} on {formatDate(template.reviewed_at)}{template.reviewer && ` by ${template.reviewer.full_name}`}.
          </p>
        )}
        {template.review_status === 'pending_review' && template.submitted_at && <p className="text-[0.9375rem] text-muted">Submitted on {formatDate(template.submitted_at)}.</p>}
      </div>

      {open === 'demo' && (
        <ConfirmDialog title="Allow this text for demonstration?" confirm="Allow for demonstration" busy={save.isPending} error={save.error} onClose={close} onConfirm={() => void run({ review_status: 'demo_approved' }, 'Allowed for demonstration.')}>
          <p>This is not a clinical review. The text can then be published for the simulator and the SMS sandbox, and stays marked &ldquo;Demonstration only&rdquo;.</p>
          <p>It is never sent through the live SMS service.</p>
        </ConfirmDialog>
      )}
      {open === 'offline' && (
        <ConfirmDialog title="Take this text offline?" confirm="Take offline" danger busy={save.isPending} error={save.error} onClose={close} onConfirm={() => void run({ is_published: false }, 'The text is offline.')}>
          <p>Mothers no longer receive it. The approval stays, so it can be published again.</p>
        </ConfirmDialog>
      )}
      {open === 'changes' && (
        <Dialog title="Request changes" onClose={close}>
          <form onSubmit={(event) => { event.preventDefault(); if (note.trim()) void run({ review_status: 'changes_requested', review_note: note.trim() }, 'Changes requested.') }}>
            <TextArea label="What has to change?" required maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} hint={template.is_published ? 'The text goes offline until it is approved again.' : undefined} />
            {save.isError && <div className="mt-3"><Notice tone="bad">{errorMessage(save.error)}</Notice></div>}
            <Actions>
              <Button onClick={close}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={!note.trim()} busy={save.isPending}>Request changes</Button>
            </Actions>
          </form>
        </Dialog>
      )}
    </Panel>
  )
}
