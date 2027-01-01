import { zodResolver } from '@hookform/resolvers/zod'
import { FlaskConical, SendHorizontal } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link, useSearchParams } from 'react-router'
import { formatPhone, normaliseKenyanMobile } from '@shared/phone.ts'
import { z } from '@/lib/zod'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, LoadingPage, Notice } from '@/components/ui/feedback'
import { TextField } from '@/components/ui/field'
import { Details, Panel } from '@/components/ui/panel'
import { SimulatedTag, Status } from '@/components/ui/status'
import { ViewTabs } from '@/components/ui/toolbar'
import { useMotherChoice } from '@/features/mothers/api'
import { MotherPicker } from '@/features/mothers/mother-picker'
import { useSettings } from '@/features/settings/api'
import { errorMessage } from '@/lib/errors'
import * as labels from '@/lib/labels'
import { useConversation, useSimulateSms } from './api'
import { ConversationBox } from './conversation-box'

const COMMANDS: [language: string, words: string[]][] = [
  ['English', ['MENU', '1', '2', '3', '4', 'HELP', 'STOP', 'START', 'YES']],
  ['Kiswahili', ['ORODHA', 'MSAADA', 'ACHA', 'ANZA', 'NDIO']],
]

const PhoneForm = z.object({
  phone: z.string().trim().transform((value, context) => {
    const phone = normaliseKenyanMobile(value)
    if (!phone) context.addIssue({ code: 'custom', message: 'Enter a Kenyan mobile number, for example 0700 000 199.' })
    return phone ?? ''
  }),
})

export default function SimulatorPage() {
  const { data: settings } = useSettings()
  const [params, setParams] = useSearchParams()
  const motherId = params.get('mother')
  const typedPhone = params.get('phone')
  const mode = params.get('as') === 'other' || typedPhone ? 'other' : 'mother'
  const mother = useMotherChoice(motherId)
  const phone = mode === 'other' ? typedPhone : (mother.data?.phone ?? null)

  return (
    <>
      <PageHeader title="SMS simulator" description="Text the system as a mother would. The messages take the same path as real SMS, but nothing leaves the system." />
      {settings && !settings.demo_mode && <div className="mb-5"><Notice tone="warn" title="The simulator is off">An administrator can turn on demonstration mode in the settings.</Notice></div>}
      <div className="grid gap-5 lg:grid-cols-[21.5rem_minmax(0,1fr)] lg:items-start">
        <Panel padded={false}>
          <ViewTabs
            label="Who is texting" value={mode} onChange={(as) => setParams(as === 'other' ? { as } : {}, { replace: true })}
            choices={[{ value: 'mother', label: 'Registered mother' }, { value: 'other', label: 'Other number' }]}
          />
          <div className="px-4 py-4 sm:px-5">
            {mode === 'mother' ? (
              <>
                <MotherPicker label="Mother" value={mother.data ?? null} onChange={(choice) => choice && setParams({ mother: choice.id })} />
                {motherId && mother.data === null && <p className="mt-3 text-muted">This record was not found. It may belong to another facility.</p>}
                {mother.isLoadingError && <div className="mt-3"><ErrorState error={mother.error} onRetry={() => void mother.refetch()} /></div>}
                {mother.data && (
                  <div className="mt-4 border-t border-line pt-4">
                    <Details items={[
                      ['SMS consent', <Status key="consent" {...labels.consentStatus[mother.data.consent_status]} />],
                      ['Language', labels.language[mother.data.preferred_language]],
                      ['Facility', mother.data.facility?.name],
                    ]} />
                    <Link to={`/mothers/${mother.data.id}`} className="link mt-3 inline-block">Open her record</Link>
                  </div>
                )}
              </>
            ) : <OtherNumber key={typedPhone} phone={typedPhone} onChoose={(value) => setParams({ phone: value })} />}
          </div>
        </Panel>
        {phone ? <Phone key={phone} phone={phone} name={mode === 'mother' ? mother.data?.full_name : undefined} off={settings?.demo_mode === false} /> : (
          <Panel>
            {motherId && mother.isPending ? <LoadingPage /> : (
              <EmptyState title="Choose who is texting">Search for a registered mother, or enter another number to see what a stranger would receive.</EmptyState>
            )}
          </Panel>
        )}
      </div>
    </>
  )
}

function OtherNumber({ phone, onChoose }: { phone: string | null; onChoose: (phone: string) => void }) {
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(PhoneForm), defaultValues: { phone: phone ? formatPhone(phone) : '' } })
  return (
    <form noValidate className="space-y-3" onSubmit={handleSubmit((values) => onChoose(values.phone))}>
      <TextField label="Phone number" type="tel" inputMode="tel" autoComplete="off" placeholder="0700 000 199" hint="A number that is not registered receives no personal information." error={errors.phone?.message} {...register('phone')} />
      <Button type="submit">Use this number</Button>
    </form>
  )
}

/** The conversation as it would look on the phone, with the field to write the next message. */
function Phone({ phone, name, off }: { phone: string; name?: string; off: boolean }) {
  const { data = [], error, isLoadingError, isPending, refetch } = useConversation('phone', phone, 60)
  const simulate = useSimulateSms()
  const { register, handleSubmit, reset, setFocus } = useForm({ defaultValues: { text: '' } })
  /** One message at a time, so that the answers come in the order of the questions. */
  const send = (text: string): boolean => {
    if (!text.trim() || simulate.isPending || off) return false
    simulate.mutate({ phone, text: text.trim() })
    return true
  }

  return (
    <Panel padded={false}>
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-3 sm:px-5">
        <div>
          <h2 className="text-[1.0625rem] leading-6">{name ?? 'Unknown sender'}</h2>
          <p className="text-[0.9375rem] text-muted tabular-nums">{formatPhone(phone)}</p>
        </div>
        <SimulatedTag>Simulated, no real SMS</SimulatedTag>
      </header>
      {isLoadingError ? <div className="p-5"><ErrorState error={error} onRetry={() => void refetch()} /></div>
        : isPending ? <LoadingPage />
        : data.length === 0 && !simulate.isPending ? <div className="min-h-72 bg-sunken"><EmptyState title="No messages with this number yet">Start with MENU.</EmptyState></div>
        : (
          <ConversationBox messages={data} label="Conversation" className="h-[26rem] sm:h-[30rem]">
            {simulate.isPending && (
              <div className="mt-3 flex flex-col items-start" role="status">
                <p className="max-w-[85%] rounded-lg rounded-bl-none border border-line bg-white px-3.5 py-2 text-ink opacity-70">{simulate.variables.text}</p>
                <p className="mt-1 text-[0.875rem] text-muted">Sending…</p>
              </div>
            )}
          </ConversationBox>
        )}
      <div className="space-y-3 border-t border-line px-4 py-4 sm:px-5">
        {simulate.isError && <Notice tone="bad">{errorMessage(simulate.error)}</Notice>}
        <form
          className="flex gap-2"
          onSubmit={handleSubmit(({ text }) => { if (send(text)) reset(); setFocus('text') })}
        >
          <input className="field flex-1" aria-label="Message from this phone" placeholder="Write as the mother" autoComplete="off" maxLength={480} disabled={off} {...register('text')} />
          <Button type="submit" variant="primary" icon={SendHorizontal} disabled={off}>Send</Button>
        </form>
        <div className="space-y-2" role="group" aria-label="Commands">
          {COMMANDS.map(([language, words]) => (
            <div key={language} className="flex flex-wrap items-center gap-1.5">
              <span className="w-20 text-[0.9375rem] text-muted">{language}</span>
              {words.map((word) => (
                <button
                  key={word} type="button" disabled={off} aria-disabled={simulate.isPending || undefined} onClick={() => send(word)}
                  className="min-h-9 min-w-9 rounded-md border border-line bg-white px-2.5 font-medium text-ink hover:border-edge hover:bg-sunken disabled:opacity-55 aria-disabled:opacity-55"
                >
                  {word}
                </button>
              ))}
            </div>
          ))}
        </div>
        <p className="flex items-start gap-2 text-[0.9375rem] text-muted">
          <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden />
          Everything here is saved like a real conversation and marked as simulated.
        </p>
      </div>
    </Panel>
  )
}
