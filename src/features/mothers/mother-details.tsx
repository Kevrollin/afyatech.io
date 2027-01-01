import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { formatPhone } from '@shared/phone.ts'
import { z } from '@/lib/zod'
import { Button } from '@/components/ui/button'
import { Actions, ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Notice } from '@/components/ui/feedback'
import { ChoiceField, TextField } from '@/components/ui/field'
import { Details, Panel } from '@/components/ui/panel'
import { Status } from '@/components/ui/status'
import { useToast } from '@/components/ui/use-toast'
import { useProfile } from '@/features/auth/session'
import { FacilityField } from '@/features/facilities/facility-field'
import { errorMessage } from '@/lib/errors'
import { formatDate } from '@/lib/format'
import * as labels from '@/lib/labels'
import { type MotherDetail, updateMother, useMotherMutation } from './api'
import { fullName, kenyanMobile } from './mother-schema'

const Form = z.object({
  fullName, phone: kenyanMobile, language: z.enum(['en', 'sw']), facilityId: z.string().min(1, 'Choose a facility.'),
})

export function EditMotherDialog({ mother, onClose }: { mother: MotherDetail; onClose: () => void }) {
  const isAdmin = useProfile().role === 'admin'
  const toast = useToast()
  const update = useMotherMutation(updateMother)
  const { register, handleSubmit, formState: { errors, dirtyFields } } = useForm({
    resolver: zodResolver(Form),
    defaultValues: { fullName: mother.full_name, phone: formatPhone(mother.phone), language: mother.preferred_language, facilityId: mother.facility_id },
  })
  const save = handleSubmit((values) => update.mutateAsync({
    id: mother.id, full_name: values.fullName, phone: values.phone, preferred_language: values.language, facility_id: values.facilityId,
  }).then(() => { toast.success('The details are saved.'); onClose() }, () => undefined))

  return (
    <Dialog title="Edit details" onClose={onClose}>
      <form onSubmit={save} noValidate className="space-y-4">
        <TextField label="Full name" autoComplete="off" error={errors.fullName?.message} {...register('fullName')} />
        <TextField label="Mobile phone" type="tel" inputMode="tel" autoComplete="off" error={errors.phone?.message} {...register('phone')} />
        {dirtyFields.phone && mother.consent_status === 'opted_in' && (
          <Notice tone="warn">Reminders will go to the new number. Please make sure that it is hers.</Notice>
        )}
        <ChoiceField legend="Language for messages" inline choices={labels.options(labels.language)} error={errors.language?.message} {...register('language')} />
        {isAdmin && (
          <FacilityField hint="After a transfer, only staff of the new facility can see this record." error={errors.facilityId?.message} {...register('facilityId')} />
        )}
        {update.isError && <Notice tone="bad">{errorMessage(update.error)}</Notice>}
        <Actions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={update.isPending}>Save</Button>
        </Actions>
      </form>
    </Dialog>
  )
}

export function DetailsPanel({ mother, onEdit }: { mother: MotherDetail; onEdit: () => void }) {
  const [closing, setClosing] = useState(false)
  const toast = useToast()
  const update = useMotherMutation(updateMother)
  const active = mother.status === 'active'
  const reactivate = () => update.mutateAsync({ id: mother.id, status: 'active' }).then(() => toast.success('The record is active again.'), toast.error)
  const deactivate = () => update.mutateAsync({ id: mother.id, status: 'inactive' }).then(() => { toast.success('The record is inactive.'); setClosing(false) }, () => undefined)

  return (
    <Panel title="Record">
      <Details columns="two-on-tablets" items={[
        ['Phone', formatPhone(mother.phone)],
        ['Language for messages', labels.language[mother.preferred_language]],
        ['Facility', mother.facility?.name],
        ['Registered', formatDate(mother.created_at)],
        ['Record status', <Status key="status" {...labels.recordStatus[mother.status]} />],
      ]} />
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" onClick={onEdit}>Edit details</Button>
        {active
          ? <Button size="sm" variant="quiet" onClick={() => setClosing(true)}>Mark as inactive</Button>
          : <Button size="sm" variant="quiet" busy={update.isPending} onClick={() => void reactivate()}>Mark as active</Button>}
      </div>
      {closing && (
        <ConfirmDialog title="Mark this record as inactive?" confirm="Mark as inactive" danger busy={update.isPending} error={update.error} onClose={() => { setClosing(false); update.reset() }} onConfirm={() => void deactivate()}>
          <p>She will not receive reminders or other messages from staff. Nothing is deleted, and you can make the record active again at any time.</p>
        </ConfirmDialog>
      )}
    </Panel>
  )
}
