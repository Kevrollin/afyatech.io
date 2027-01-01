import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from '@/lib/zod'
import { Button } from '@/components/ui/button'
import { Actions, Dialog } from '@/components/ui/dialog'
import { Notice } from '@/components/ui/feedback'
import { SelectField, TextArea, TextField } from '@/components/ui/field'
import { useToast } from '@/components/ui/use-toast'
import { useProfile } from '@/features/auth/session'
import { FacilityField } from '@/features/facilities/facility-field'
import type { MotherChoice } from '@/features/mothers/api'
import { MotherPicker } from '@/features/mothers/mother-picker'
import { errorMessage } from '@/lib/errors'
import { withRule } from '@/lib/form'
import { formatWeekday, fromInputs, toDateInput, toTimeInput } from '@/lib/format'
import * as labels from '@/lib/labels'
import { type EditableAppointment, useSaveAppointment } from './api'

const Form = withRule(z.object({
  facilityId: z.string().min(1, 'Choose a facility.'),
  date: z.string().min(1, 'Choose a date.'),
  time: z.string().min(1, 'Choose a time.'),
  type: z.enum(['antenatal_visit', 'ultrasound', 'laboratory', 'vaccination', 'postnatal_visit', 'other']),
  notes: z.string().trim().max(500, 'Please shorten the note.'),
}), 'date', (values) => values.date && values.time && fromInputs(values.date, values.time) <= new Date() ? 'Choose a date and time in the future.' : null)

type Consent = MotherChoice['consent_status']

/** Books an appointment, or changes the date and details of one. */
export function AppointmentForm({ mother, appointment, activePregnancyId, onClose }: {
  /** Leave out to let the user search for the mother. */
  mother?: { id: string; full_name: string; facility_id: string; consent_status: Consent }
  appointment?: EditableAppointment
  activePregnancyId?: string
  onClose: () => void
}) {
  const toast = useToast()
  const profile = useProfile()
  const save = useSaveAppointment()
  const [picked, setPicked] = useState<MotherChoice | null>(null)
  const [missingMother, setMissingMother] = useState(false)
  const person = mother ?? picked
  const { register, handleSubmit, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(Form),
    defaultValues: {
      facilityId: appointment?.facility_id ?? mother?.facility_id ?? profile.facilityId ?? '',
      date: appointment ? toDateInput(appointment.scheduled_at) : '', time: appointment ? toTimeInput(appointment.scheduled_at) : '09:00',
      type: appointment?.type ?? 'antenatal_visit', notes: appointment?.notes ?? '',
    },
  })

  const submit = handleSubmit(async (form) => {
    if (!person) {
      setMissingMother(true)
      return
    }
    const values = { facility_id: form.facilityId, scheduled_at: fromInputs(form.date, form.time).toISOString(), type: form.type, notes: form.notes || null }
    try {
      await save.mutateAsync(appointment
        ? { id: appointment.id, values }
        : { values: { ...values, mother_id: person.id, pregnancy_id: activePregnancyId } })
      toast.success(`${appointment ? 'Saved' : 'Booked'}: ${person.full_name}, ${formatWeekday(values.scheduled_at)}.`)
      onClose()
    } catch {
      // Shown in the dialog.
    }
  })

  return (
    <Dialog title={appointment ? 'Change appointment' : 'Book appointment'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {mother ? <p>For <strong className="text-ink">{mother.full_name}</strong></p> : (
          <MotherPicker
            label="Mother" value={picked} error={missingMother && !picked ? 'Choose a mother.' : undefined}
            onChange={(choice) => {
              setPicked(choice)
              if (choice) setValue('facilityId', choice.facility_id)
            }}
          />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Date" type="date" min={toDateInput()} error={errors.date?.message} {...register('date')} />
          <TextField label="Time" type="time" step={300} error={errors.time?.message} {...register('time')} />
        </div>
        <SelectField label="Type" choices={labels.options(labels.appointmentType)} error={errors.type?.message} {...register('type')} />
        <FacilityField placeholder="Choose a facility" error={errors.facilityId?.message} {...register('facilityId')} />
        <TextArea label="Notes for staff" optional hint="Never included in an SMS." error={errors.notes?.message} {...register('notes')} />
        {person && person.consent_status !== 'opted_in' && (
          <Notice tone="warn">She does not receive messages ({labels.consentStatus[person.consent_status].label.toLowerCase()}), so no reminder will be sent.</Notice>
        )}
        {save.isError && <Notice tone="bad">{errorMessage(save.error)}</Notice>}
        <Actions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>{appointment ? 'Save changes' : 'Book appointment'}</Button>
        </Actions>
      </form>
    </Dialog>
  )
}
