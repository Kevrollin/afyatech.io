import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { formatPhone, normaliseKenyanPhone } from '@shared/phone.ts'
import { unsupportedCharacters } from '@shared/sms/encoding.ts'
import { z } from '@/lib/zod'
import { Button } from '@/components/ui/button'
import { Actions, Dialog } from '@/components/ui/dialog'
import { Notice } from '@/components/ui/feedback'
import { ChoiceField, TextField } from '@/components/ui/field'
import { useToast } from '@/components/ui/use-toast'
import { errorMessage } from '@/lib/errors'
import * as labels from '@/lib/labels'
import { type FacilityRow, useSaveFacility } from './api'
import { FacilitySmsPreview } from './facility-sms-preview'

const smsText = (max: number) => z.string().trim().max(max, `At most ${max} characters.`).refine(
  (text) => unsupportedCharacters(text).length === 0,
  { error: (issue) => `An SMS cannot carry these characters: ${unsupportedCharacters(String(issue.input)).join(' ')}` },
)

const Form = z.object({
  name: smsText(120).refine((name) => name.length >= 2, 'Enter the name of the facility.'),
  county: z.string().trim().max(60, 'At most 60 characters.'),
  location: smsText(160),
  phone: z.string().trim().refine((phone) => !phone || normaliseKenyanPhone(phone), 'Enter a Kenyan phone number, for example 020 271 2345.'),
  openingHours: smsText(80),
  openingHoursSw: smsText(80),
  noteEn: smsText(160),
  noteSw: smsText(160),
  status: z.enum(['active', 'inactive']),
})

export function FacilityForm({ facility, onClose }: { facility?: FacilityRow; onClose: () => void }) {
  const toast = useToast()
  const save = useSaveFacility()
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    resolver: zodResolver(Form),
    defaultValues: {
      name: facility?.name ?? '', county: facility?.county ?? '', location: facility?.location ?? '', phone: facility?.phone ? formatPhone(facility.phone) : '',
      openingHours: facility?.opening_hours ?? '', openingHoursSw: facility?.opening_hours_sw ?? '',
      noteEn: facility?.sms_note_en ?? '', noteSw: facility?.sms_note_sw ?? '', status: facility?.status ?? 'active',
    },
  })
  const form = useWatch({ control })
  const values = {
    name: form.name?.trim() || 'Name of the facility', county: form.county?.trim() || null, location: form.location?.trim() || null,
    phone: normaliseKenyanPhone(form.phone ?? ''), opening_hours: form.openingHours?.trim() || null, opening_hours_sw: form.openingHoursSw?.trim() || null,
    sms_note_en: form.noteEn?.trim() || null, sms_note_sw: form.noteSw?.trim() || null,
  }
  const submit = handleSubmit(({ name, status }) => save.mutateAsync({ id: facility?.id, values: { ...values, name, status } })
    .then(() => { toast.success(`${name} is saved.`); onClose() }, () => undefined))

  return (
    <Dialog title={facility ? 'Edit facility' : 'Add facility'} onClose={onClose} wide>
      <form onSubmit={submit} noValidate>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-4">
            <TextField label="Name" error={errors.name?.message} {...register('name')} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Town or road" optional error={errors.location?.message} {...register('location')} />
              <TextField label="County" optional error={errors.county?.message} {...register('county')} />
            </div>
            <TextField label="Phone" type="tel" optional error={errors.phone?.message} {...register('phone')} />
            <TextField label="Opening hours, English" optional placeholder="Mon to Fri, 8:00 AM to 5:00 PM" error={errors.openingHours?.message} {...register('openingHours')} />
            <TextField label="Opening hours, Kiswahili" optional placeholder="Jumatatu hadi Ijumaa, 2:00 asubuhi hadi 11:00 jioni" error={errors.openingHoursSw?.message} {...register('openingHoursSw')} />
            <TextField label="Extra line in the SMS, English" optional error={errors.noteEn?.message} {...register('noteEn')} />
            <TextField label="Extra line in the SMS, Kiswahili" optional error={errors.noteSw?.message} {...register('noteSw')} />
            {facility && (
              <ChoiceField legend="Status" inline hint="An inactive facility cannot be chosen for new records." choices={labels.options(labels.recordStatus)} {...register('status')} />
            )}
          </div>
          <FacilitySmsPreview facility={values} />
        </div>
        {save.isError && <div className="mt-4"><Notice tone="bad">{errorMessage(save.error)}</Notice></div>}
        <Actions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>{facility ? 'Save' : 'Add facility'}</Button>
        </Actions>
      </form>
    </Dialog>
  )
}
