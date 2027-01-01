import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { dueDateFromLmp, gestation } from '@shared/dates.ts'
import { z } from '@/lib/zod'
import { PageHeader } from '@/components/layout/page-header'
import { Button, ButtonLink } from '@/components/ui/button'
import { Actions } from '@/components/ui/dialog'
import { Notice } from '@/components/ui/feedback'
import { ChoiceField, SelectField, TextField } from '@/components/ui/field'
import { Panel } from '@/components/ui/panel'
import { useToast } from '@/components/ui/use-toast'
import { useProfile } from '@/features/auth/session'
import { FacilityField } from '@/features/facilities/facility-field'
import { errorMessage } from '@/lib/errors'
import { withRule } from '@/lib/form'
import { formatDate, toDateInput } from '@/lib/format'
import * as labels from '@/lib/labels'
import { useRegisterMother } from './api'
import { CONSENT_STATEMENT, fullName, kenyanMobile, pregnancyDateProblem } from './mother-schema'

const Form = withRule(z.object({
  fullName,
  phone: kenyanMobile,
  language: z.enum(['en', 'sw'], 'Choose a language.'),
  facilityId: z.string().min(1, 'Choose a facility.'),
  basis: z.enum(['lmp', 'ultrasound', 'facility_record', 'later']),
  date: z.string(),
  consent: z.enum(['yes', 'no', 'later'], 'Record what she decided.'),
  consentNote: z.string().trim().max(300, 'Please shorten the note.'),
}), 'date', (values) => values.basis === 'later' ? null : pregnancyDateProblem(values.basis, values.date))

export default function RegisterMotherPage() {
  const profile = useProfile()
  const navigate = useNavigate()
  const toast = useToast()
  const registerMother = useRegisterMother()
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    resolver: zodResolver(Form),
    defaultValues: { fullName: '', phone: '', facilityId: profile.facilityId ?? '', basis: 'lmp', date: '', consentNote: '' },
  })
  const [basis, date, language] = useWatch({ control, name: ['basis', 'date', 'language'] })

  const dateOk = basis !== 'later' && !pregnancyDateProblem(basis, date ?? '')
  const dueDate = dateOk ? (basis === 'lmp' ? dueDateFromLmp(date) : date) : null
  const age = dueDate ? gestation(dueDate, toDateInput()) : null

  const save = handleSubmit(async (values) => {
    try {
      const id = await registerMother.mutateAsync({
        fullName: values.fullName, phone: values.phone, language: values.language, facilityId: values.facilityId,
        consent: values.consent === 'later' ? null : values.consent === 'yes', consentNote: values.consentNote,
        pregnancy: values.basis === 'later' ? null : { basis: values.basis, date: values.date },
      })
      toast.success(`${values.fullName} is registered.`)
      void navigate(`/mothers/${id}`)
    } catch {
      // Shown above the buttons.
    }
  })

  return (
    <>
      <PageHeader title="Register mother" back={{ to: '/mothers', label: 'Mothers' }} />
      <form onSubmit={save} noValidate className="max-w-3xl space-y-5">
        <Panel title="Contact">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Full name" autoComplete="off" autoFocus error={errors.fullName?.message} {...register('fullName')} />
            <TextField label="Mobile phone" type="tel" inputMode="tel" autoComplete="off" placeholder="0712 345 678" hint="She receives messages on this number." error={errors.phone?.message} {...register('phone')} />
            <ChoiceField legend="Language for messages" inline choices={labels.options(labels.language)} error={errors.language?.message} {...register('language')} />
            {profile.role === 'admin'
              ? <FacilityField placeholder="Choose a facility" error={errors.facilityId?.message} {...register('facilityId')} />
              : <div><p className="mb-1 font-semibold text-ink">Facility</p><p className="py-2">{profile.facilityName}</p></div>}
          </div>
        </Panel>

        <Panel title="Pregnancy">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Due date is based on" error={errors.basis?.message} {...register('basis')}
              choices={[
                { value: 'lmp', label: 'First day of the last period' }, { value: 'ultrasound', label: 'Ultrasound' },
                { value: 'facility_record', label: 'Facility record' }, { value: 'later', label: 'Not known yet' },
              ]}
            />
            {basis !== 'later' && (
              <TextField
                label={basis === 'lmp' ? 'First day of the last period' : 'Estimated due date'} type="date" error={errors.date?.message} {...register('date')}
                hint={dueDate && (
                  <>{basis === 'lmp' && <>Estimated due date {formatDate(dueDate)}. </>}{age && <>{age.weeks} weeks and {age.days} days today.</>}</>
                )}
              />
            )}
          </div>
        </Panel>

        <Panel title="Consent to SMS" description="Read this to the mother and record her decision.">
          <blockquote className="mb-4 border-l-3 border-accent pl-4 text-ink" lang={language === 'sw' ? 'sw' : 'en'}>
            {CONSENT_STATEMENT[language === 'sw' ? 'sw' : 'en']}
          </blockquote>
          <ChoiceField
            legend="Her decision" error={errors.consent?.message} {...register('consent')}
            choices={[
              { value: 'yes', label: 'She agrees to receive messages' },
              { value: 'no', label: 'She does not want messages' },
              { value: 'later', label: 'Not asked yet', description: 'No reminders are sent until she agrees.' },
            ]}
          />
          <TextField label="Note" optional className="mt-4" placeholder="For example: consent form signed" error={errors.consentNote?.message} {...register('consentNote')} />
        </Panel>

        {registerMother.isError && <Notice tone="bad" title="She was not registered">{errorMessage(registerMother.error)}</Notice>}
        <Actions>
          <ButtonLink to="/mothers">Cancel</ButtonLink>
          <Button type="submit" variant="primary" busy={registerMother.isPending}>Register mother</Button>
        </Actions>
      </form>
    </>
  )
}
