import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { TextField } from '@/components/ui/field'
import { useToast } from '@/components/ui/use-toast'
import { formatLongDate, formatTime, toDateInput } from '@/lib/format'
import { type EditableAppointment, useSaveAppointment } from './api'
import { AppointmentForm } from './appointment-form'

type Mother = NonNullable<Parameters<typeof AppointmentForm>[0]['mother']>

/** The buttons next to an appointment. Which ones appear depends on its date and status. */
export function AppointmentActions({ appointment, mother }: { appointment: EditableAppointment; mother: Mother }) {
  const [open, setOpen] = useState<'change' | 'cancel' | null>(null)
  const [reason, setReason] = useState('')
  const save = useSaveAppointment()
  const toast = useToast()
  const close = () => { setOpen(null); save.reset() }

  const setStatus = (status: 'completed' | 'missed' | 'cancelled' | 'scheduled', text: string) =>
    save.mutateAsync({ id: appointment.id, values: { status, cancel_reason: status === 'cancelled' ? reason.trim() || null : null } })
      .then(() => { toast.success(text); setOpen(null) })
      .catch((error: unknown) => { if (status !== 'cancelled') toast.error(error) })

  const now = new Date()
  const over = new Date(appointment.scheduled_at) <= now
  const today = toDateInput(appointment.scheduled_at) === toDateInput(now)

  if (appointment.status !== 'scheduled') {
    // Corrects a wrong click. A cancelled appointment in the past has nothing left to correct.
    if (appointment.status === 'cancelled' && over) return null
    return <Button size="sm" variant="quiet" className="-my-1.5 -ml-3" busy={save.isPending} onClick={() => void setStatus('scheduled', 'The appointment is open again.')}>Reopen</Button>
  }
  return (
    // Pulled out, so that the words stand in line with the rest of the row.
    <div className={`-my-1.5 flex gap-1 max-md:flex-wrap ${over || today ? '' : '-ml-3'}`}>
      {(over || today) && <Button size="sm" busy={save.isPending} onClick={() => void setStatus('completed', 'Marked as completed.')}>Completed</Button>}
      {over && <Button size="sm" disabled={save.isPending} onClick={() => void setStatus('missed', 'Marked as missed.')}>Missed</Button>}
      {!over && <Button size="sm" variant="quiet" onClick={() => setOpen('change')}>Change</Button>}
      {!over && <Button size="sm" variant="quiet" onClick={() => setOpen('cancel')}>Cancel</Button>}

      {open === 'change' && <AppointmentForm mother={mother} appointment={appointment} onClose={close} />}
      {open === 'cancel' && (
        <ConfirmDialog title="Cancel this appointment?" confirm="Cancel appointment" danger busy={save.isPending} error={save.error} onClose={close} onConfirm={() => void setStatus('cancelled', 'The appointment is cancelled.')}>
          <p><strong className="text-ink">{mother.full_name}</strong>, {formatLongDate(appointment.scheduled_at)} at {formatTime(appointment.scheduled_at)}.</p>
          <p>Its reminder will not be sent. She is not informed automatically, so please tell her.</p>
          <TextField label="Reason" optional maxLength={200} value={reason} onChange={(event) => setReason(event.target.value)} />
        </ConfirmDialog>
      )}
    </div>
  )
}
