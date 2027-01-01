import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { dueDateFromLmp } from '@shared/dates.ts'
import { z } from '@/lib/zod'
import { Button } from '@/components/ui/button'
import { Actions, Dialog } from '@/components/ui/dialog'
import { Notice } from '@/components/ui/feedback'
import { ChoiceField, SelectField, TextField } from '@/components/ui/field'
import { Details, Panel } from '@/components/ui/panel'
import { Status } from '@/components/ui/status'
import { useToast } from '@/components/ui/use-toast'
import { dueInText, gestationText } from '@/features/pregnancies/gestation-text'
import { errorMessage } from '@/lib/errors'
import { withRule } from '@/lib/form'
import { formatDate, toDateInput } from '@/lib/format'
import * as labels from '@/lib/labels'
import { addPregnancy, type MotherDetail, updatePregnancy, useMotherMutation } from './api'
import { pregnancyDateProblem } from './mother-schema'

type Pregnancy = MotherDetail['pregnancies'][number]

const DateForm = withRule(
  z.object({ basis: z.enum(['lmp', 'ultrasound', 'facility_record']), date: z.string() }),
  'date', (values) => pregnancyDateProblem(values.basis, values.date),
)

function PregnancyDialog({ motherId, pregnancy, onClose }: { motherId: string; pregnancy?: Pregnancy; onClose: () => void }) {
  const toast = useToast()
  const add = useMotherMutation(addPregnancy)
  const update = useMotherMutation(updatePregnancy)
  const save = pregnancy ? update : add
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    resolver: zodResolver(DateForm),
    defaultValues: {
      basis: pregnancy?.due_date_basis ?? 'lmp',
      date: pregnancy ? (pregnancy.due_date_basis === 'lmp' ? pregnancy.lmp_date ?? '' : pregnancy.due_date) : '',
    },
  })
  const [basis, date] = useWatch({ control, name: ['basis', 'date'] })
  const dueDate = pregnancyDateProblem(basis, date) ? null : basis === 'lmp' ? dueDateFromLmp(date) : date

  const submit = handleSubmit((values) => {
    const dates = {
      due_date_basis: values.basis,
      lmp_date: values.basis === 'lmp' ? values.date : null,
      due_date: values.basis === 'lmp' ? dueDateFromLmp(values.date) : values.date,
    }
    return (pregnancy ? update.mutateAsync({ id: pregnancy.id, ...dates }) : add.mutateAsync({ mother_id: motherId, ...dates }))
      .then(() => { toast.success('The pregnancy dates are saved.'); onClose() }, () => undefined)
  })

  return (
    <Dialog title={pregnancy ? 'Correct the dates' : 'Add pregnancy'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <SelectField
          label="Due date is based on" {...register('basis')}
          choices={[{ value: 'lmp', label: 'First day of the last period' }, { value: 'ultrasound', label: 'Ultrasound' }, { value: 'facility_record', label: 'Facility record' }]}
        />
        <TextField
          label={basis === 'lmp' ? 'First day of the last period' : 'Estimated due date'} type="date" error={errors.date?.message} {...register('date')}
          hint={dueDate && <>{basis === 'lmp' && <>Estimated due date {formatDate(dueDate)}. </>}{gestationText(dueDate)} today.</>}
        />
        {save.isError && <Notice tone="bad">{errorMessage(save.error)}</Notice>}
        <Actions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>Save</Button>
        </Actions>
      </form>
    </Dialog>
  )
}

const CloseForm = z.object({
  status: z.enum(['completed', 'ended'], 'Choose one.'),
  endedOn: z.string().min(1, 'Choose a date.').refine((date) => date <= toDateInput(), 'This date is in the future.'),
})

function ClosePregnancyDialog({ pregnancy, onClose }: { pregnancy: Pregnancy; onClose: () => void }) {
  const toast = useToast()
  const save = useMotherMutation(updatePregnancy)
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(CloseForm), defaultValues: { endedOn: toDateInput() } })
  const submit = handleSubmit(({ status, endedOn }) => save.mutateAsync({ id: pregnancy.id, status, ended_on: endedOn })
    .then(() => { toast.success('The pregnancy is closed.'); onClose() }, () => undefined))

  return (
    <Dialog title="Close this pregnancy" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p>It stays in her history. Appointments that are already booked, such as postnatal visits, are not changed.</p>
        <ChoiceField
          legend="Reason" error={errors.status?.message} {...register('status')}
          choices={[{ value: 'completed', label: 'The baby was born' }, { value: 'ended', label: 'Ended for another reason' }]}
        />
        <TextField label="Date" type="date" max={toDateInput()} error={errors.endedOn?.message} {...register('endedOn')} />
        {save.isError && <Notice tone="bad">{errorMessage(save.error)}</Notice>}
        <Actions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>Close pregnancy</Button>
        </Actions>
      </form>
    </Dialog>
  )
}

export function PregnancyPanel({ mother }: { mother: MotherDetail }) {
  const [open, setOpen] = useState<'add' | 'correct' | 'close' | null>(null)
  const toast = useToast()
  const save = useMotherMutation(updatePregnancy)
  const active = mother.pregnancies.find((pregnancy) => pregnancy.status === 'active')
  const earlier = mother.pregnancies.filter((pregnancy) => pregnancy.status !== 'active')
  const reopen = ({ id }: Pregnancy) =>
    save.mutateAsync({ id, status: 'active' }).then(() => toast.success('The pregnancy is active again.'), toast.error)

  return (
    <Panel title="Pregnancy">
      {active ? (
        <>
          <Details items={[
            ['Today', <span key="weeks" className="text-lg font-semibold">{gestationText(active.due_date)}</span>],
            ['Estimated due date', <>{formatDate(active.due_date)} <span className="text-muted">({dueInText(active.due_date)})</span></>],
            ['Based on', active.due_date_basis === 'lmp' && active.lmp_date ? `Last menstrual period, ${formatDate(active.lmp_date)}` : labels.dueDateBasis[active.due_date_basis]],
          ]} />
          <details className="mt-3 text-[0.9375rem]">
            <summary className="link w-fit">How is this worked out?</summary>
            <p className="mt-1 text-muted">
              A pregnancy is counted as 40 weeks (280 days) from the first day of the last period. The weeks shown are 40 weeks minus the time left until the estimated due date.
              It is arithmetic for planning appointments, not a clinical assessment.
            </p>
          </details>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setOpen('correct')}>Correct dates</Button>
            <Button size="sm" variant="quiet" onClick={() => setOpen('close')}>Close pregnancy</Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-muted">No active pregnancy on record.</p>
          <Button size="sm" className="mt-3" onClick={() => setOpen('add')}>Add pregnancy</Button>
        </>
      )}
      {earlier.length > 0 && (
        <ul className="mt-4 space-y-3 border-t border-line pt-3">
          {earlier.map((pregnancy) => (
            <li key={pregnancy.id} className="flex items-start justify-between gap-3">
              <span>
                <Status {...labels.pregnancyStatus[pregnancy.status]} />
                <span className="block text-[0.9375rem] text-muted">{pregnancy.ended_on ? `Closed ${formatDate(pregnancy.ended_on)}` : `Due date was ${formatDate(pregnancy.due_date)}`}</span>
              </span>
              {!active && <Button size="sm" variant="quiet" busy={save.isPending} onClick={() => void reopen(pregnancy)}>Reopen</Button>}
            </li>
          ))}
        </ul>
      )}
      {open === 'add' && <PregnancyDialog motherId={mother.id} onClose={() => setOpen(null)} />}
      {open === 'correct' && active && <PregnancyDialog motherId={mother.id} pregnancy={active} onClose={() => setOpen(null)} />}
      {open === 'close' && active && <ClosePregnancyDialog pregnancy={active} onClose={() => setOpen(null)} />}
    </Panel>
  )
}
