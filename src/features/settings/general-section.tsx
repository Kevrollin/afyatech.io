import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { z } from '@/lib/zod'
import { Button } from '@/components/ui/button'
import { ErrorState, LoadingPage, Notice } from '@/components/ui/feedback'
import { CheckField, SelectField, TextField } from '@/components/ui/field'
import { Panel } from '@/components/ui/panel'
import { useToast } from '@/components/ui/use-toast'
import { errorMessage } from '@/lib/errors'
import { withRule } from '@/lib/form'
import * as labels from '@/lib/labels'
import type { Row } from '@/lib/supabase'
import { useSaveSettings, useSettings } from './api'

const hours = z.coerce.number('Enter a number of hours.').int('Whole hours only.').min(1, 'At least 1 hour.').max(168, 'At most 168 hours (7 days).')
const Form = withRule(withRule(z.object({
  reminders_enabled: z.boolean(),
  reminder_lead_hours: hours,
  second: z.boolean(),
  second_reminder_lead_hours: z.union([z.literal(''), hours]),
  send_window_start: z.string().min(1, 'Choose a time.'),
  send_window_end: z.string().min(1, 'Choose a time.'),
  max_send_attempts: z.coerce.number(),
  default_language: z.enum(['en', 'sw']),
  message_retention_days: z.coerce.number('Enter a number of days.').int('Whole days only.').min(7, 'At least 7 days.').max(365, 'At most 365 days.'),
  demo_mode: z.boolean(),
}), 'send_window_end', (values) => values.send_window_end && values.send_window_start >= values.send_window_end ? 'Must be later than the first time.' : null), 'second_reminder_lead_hours', (values) => {
  if (!values.second) return null
  if (values.second_reminder_lead_hours === '') return 'Enter a number of hours.'
  return values.second_reminder_lead_hours >= values.reminder_lead_hours ? 'Must be closer to the appointment than the first reminder.' : null
})

export function GeneralSection() {
  const { data, error, isLoadingError, refetch } = useSettings()
  if (isLoadingError) return <ErrorState error={error} onRetry={() => void refetch()} />
  return data ? <SettingsForm key={data.updated_at} settings={data} /> : <LoadingPage />
}

function SettingsForm({ settings }: { settings: Row<'system_settings'> }) {
  const toast = useToast()
  const save = useSaveSettings()
  const { register, handleSubmit, control, formState: { errors, isDirty } } = useForm({
    resolver: zodResolver(Form),
    defaultValues: {
      reminders_enabled: settings.reminders_enabled, reminder_lead_hours: settings.reminder_lead_hours,
      second: settings.second_reminder_lead_hours !== null, second_reminder_lead_hours: settings.second_reminder_lead_hours ?? '',
      send_window_start: settings.send_window_start.slice(0, 5), send_window_end: settings.send_window_end.slice(0, 5),
      max_send_attempts: settings.max_send_attempts, default_language: settings.default_language,
      message_retention_days: settings.message_retention_days, demo_mode: settings.demo_mode,
    },
  })
  const [enabled, second, demo] = useWatch({ control, name: ['reminders_enabled', 'second', 'demo_mode'] })

  const submit = handleSubmit(({ second: hasSecond, second_reminder_lead_hours, ...values }) =>
    save.mutateAsync({ ...values, second_reminder_lead_hours: hasSecond && second_reminder_lead_hours !== '' ? second_reminder_lead_hours : null })
      .then(() => toast.success('The settings are saved.'), () => undefined))

  return (
    <form onSubmit={submit} noValidate className="max-w-3xl space-y-5">
      <Panel title="Appointment reminders" description="Changes also apply to appointments that are already booked.">
        <div className="space-y-5">
          <CheckField label="Send reminders automatically" hint="When this is off, reminders are still planned but none are sent." {...register('reminders_enabled')} />
          {!enabled && settings.reminders_enabled && <Notice tone="warn">No mother will receive an automatic reminder after you save this.</Notice>}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Hours before the appointment" type="number" min={1} max={168} inputMode="numeric" error={errors.reminder_lead_hours?.message} {...register('reminder_lead_hours')} />
            <SelectField label="Attempts if the SMS service fails" hint="Only temporary failures are tried again." choices={['1', '2', '3', '4', '5'].map((value) => ({ value, label: value }))} {...register('max_send_attempts')} />
          </div>
          <CheckField label="Send a second reminder" {...register('second')} />
          {second && <TextField className="sm:max-w-[calc(50%-0.5rem)]" label="Hours before the appointment, second reminder" type="number" min={1} max={167} inputMode="numeric" error={errors.second_reminder_lead_hours?.message} {...register('second_reminder_lead_hours')} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Send no earlier than" type="time" error={errors.send_window_start?.message} {...register('send_window_start')} />
            <TextField label="Send no later than" type="time" hint="Kenyan time. Reminders are moved into these hours." error={errors.send_window_end?.message} {...register('send_window_end')} />
          </div>
        </div>
      </Panel>
      <Panel title="Messages">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Language for unknown numbers" hint="Registered mothers have their own preference." choices={labels.options(labels.language)} {...register('default_language')} />
          <TextField label="Delete message texts after (days)" type="number" min={7} max={365} inputMode="numeric" hint="Date, type and status stay for the reports." error={errors.message_retention_days?.message} {...register('message_retention_days')} />
        </div>
      </Panel>
      <Panel title="Demonstration mode">
        <CheckField label="Demonstration environment" hint="Turns on the SMS simulator and allows texts marked “Demonstration only”. Turn it off before real mothers are registered." {...register('demo_mode')} />
        {!demo && settings.demo_mode && <div className="mt-4"><Notice tone="warn">After saving, the simulator stops working and only texts with a clinical review can be sent.</Notice></div>}
      </Panel>
      {save.isError && <Notice tone="bad">{errorMessage(save.error)}</Notice>}
      <div className="flex justify-end"><Button type="submit" variant="primary" disabled={!isDirty} busy={save.isPending}>Save settings</Button></div>
    </form>
  )
}
