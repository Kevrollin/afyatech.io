import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Actions, ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Notice } from '@/components/ui/feedback'
import { ChoiceField, TextField } from '@/components/ui/field'
import { Panel } from '@/components/ui/panel'
import { Status } from '@/components/ui/status'
import { useToast } from '@/components/ui/use-toast'
import { useProfile } from '@/features/auth/session'
import { errorMessage } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import * as labels from '@/lib/labels'
import type { Enums } from '@/lib/supabase'
import { type MotherDetail, recordConsent, useMotherMutation } from './api'
import { CONSENT_STATEMENT } from './mother-schema'

const MEANING: Record<Enums['consent_status'], string> = {
  opted_in: 'Reminders and health information are sent to her phone.',
  not_recorded: 'Nothing is sent until she agrees.',
  declined: 'Nothing is sent. Record her agreement if she changes her mind.',
  opted_out: 'Nothing is sent. Only she can start messages again, by texting START and then YES.',
}
const SHOWN = 4

export function ConsentPanel({ mother }: { mother: MotherDetail }) {
  const profile = useProfile()
  const toast = useToast()
  const [open, setOpen] = useState<'decision' | 'opt-out' | null>(null)
  const [decision, setDecision] = useState<'opt_in' | 'decline'>()
  const [note, setNote] = useState('')
  const [all, setAll] = useState(false)
  const record = useMotherMutation(recordConsent)
  const status = mother.consent_status
  const events = all ? mother.consent_events : mother.consent_events.slice(0, SHOWN)

  const close = () => { setOpen(null); setDecision(undefined); setNote(''); record.reset() }
  const save = (event: 'opt_in' | 'decline' | 'opt_out') =>
    record.mutateAsync({ mother_id: mother.id, event_type: event, channel: 'dashboard', recorded_by: profile.id, note: note.trim() || null })
      .then(() => { toast.success(`Recorded: ${labels.consentEvent[event].toLowerCase()}.`); close() }, () => undefined)

  return (
    <Panel title="SMS consent">
      <p className="font-semibold text-ink"><Status {...labels.consentStatus[status]} /></p>
      <p className="mt-1">{MEANING[status]}</p>
      {mother.status === 'active' && status !== 'opted_out' && (
        <div className="mt-3">
          {status === 'opted_in'
            ? <Button size="sm" onClick={() => setOpen('opt-out')}>Stop messages</Button>
            : <Button size="sm" variant={status === 'not_recorded' ? 'primary' : 'secondary'} onClick={() => setOpen('decision')}>Record her decision</Button>}
        </div>
      )}
      {events.length > 0 && (
        <ol className="mt-4 space-y-3 border-t border-line pt-3">
          {events.map((event) => (
            <li key={event.id}>
              <span className="block text-ink">{labels.consentEvent[event.event_type]}</span>
              <span className="block text-[0.9375rem] text-muted">
                {formatDateTime(event.created_at)}, {event.channel === 'sms' ? 'by SMS' : event.staff ? `recorded by ${event.staff.full_name}` : 'recorded by staff'}
              </span>
              {event.note && <span className="block text-[0.9375rem]">{event.note}</span>}
            </li>
          ))}
        </ol>
      )}
      {mother.consent_events.length > SHOWN && !all && <Button size="sm" variant="quiet" className="mt-2 -ml-3" onClick={() => setAll(true)}>Show all {mother.consent_events.length}</Button>}

      {open === 'decision' && (
        <Dialog title="Record her decision" onClose={close}>
          <div className="space-y-4">
            <p>Read this to {mother.full_name}:</p>
            <blockquote className="border-l-3 border-accent pl-4 text-ink" lang={mother.preferred_language}>{CONSENT_STATEMENT[mother.preferred_language]}</blockquote>
            <ChoiceField
              legend="Her decision" name="decision" onChange={(event) => setDecision(event.target.value as 'opt_in' | 'decline')}
              choices={[{ value: 'opt_in', label: 'She agrees to receive messages' }, ...(status === 'declined' ? [] : [{ value: 'decline', label: 'She does not want messages' }])]}
            />
            <TextField label="Note" optional maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
            {record.isError && <Notice tone="bad">{errorMessage(record.error)}</Notice>}
          </div>
          <Actions>
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" disabled={!decision} busy={record.isPending} onClick={() => decision && void save(decision)}>Record</Button>
          </Actions>
        </Dialog>
      )}
      {open === 'opt-out' && (
        <ConfirmDialog title="Stop messages?" confirm="Stop messages" danger busy={record.isPending} error={record.error} onClose={close} onConfirm={() => void save('opt_out')}>
          <p>Use this when {mother.full_name} asks you to stop. She will not receive reminders or health information.</p>
          <p>Staff cannot undo it. She can start again herself by texting START and then YES.</p>
          <TextField label="Note" optional maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
        </ConfirmDialog>
      )}
    </Panel>
  )
}
