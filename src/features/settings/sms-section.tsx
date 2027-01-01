import { Copy, PlugZap } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button, IconButton } from '@/components/ui/button'
import { ErrorState, LoadingPage, Notice } from '@/components/ui/feedback'
import { Details, Panel } from '@/components/ui/panel'
import { Status } from '@/components/ui/status'
import { useToast } from '@/components/ui/use-toast'
import { copyText } from '@/lib/browser'
import { env } from '@/lib/env'
import { errorMessage } from '@/lib/errors'
import { formatWhen } from '@/lib/format'
import { useLiveStatus } from '@/lib/live'
import { useSchedulerStatus, useSystemStatus, useTestConnection } from './api'

const yesNo = (value: boolean, yes = 'Set', no = 'Not set') => <Status label={value ? yes : no} tone={value ? 'good' : 'warn'} />

export function SmsSection() {
  const status = useSystemStatus()
  const test = useTestConnection()
  if (status.isLoadingError) return <ErrorState error={status.error} onRetry={() => void status.refetch()} />
  if (!status.data) return <LoadingPage />
  const { outboundProvider, africasTalking } = status.data
  const sandbox = africasTalking.environment === 'sandbox'

  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
      <Panel title="Where messages go">
        {outboundProvider === 'simulator' ? (
          <Notice title="Built-in simulator">Reminders and messages from staff are recorded and marked as simulated. No SMS leaves the system.</Notice>
        ) : (
          <Notice tone="good" title={`Africa's Talking ${sandbox ? 'sandbox' : 'live service'}`}>
            {sandbox ? 'Messages go to the sandbox. Only its phone simulator receives them, no real phone does.' : 'Messages are sent to real phones and cost money.'}
          </Notice>
        )}
        <p className="mt-3 text-muted">This is chosen with the secret SMS_PROVIDER in Supabase, so it cannot be changed by accident from here.</p>
      </Panel>
      <Panel title="Africa's Talking">
        <Details columns="two" items={[
          ['API key and username', yesNo(africasTalking.configured)],
          ['Environment', africasTalking.environment ? (sandbox ? 'Sandbox' : 'Live') : 'Not known yet'],
          ['Sender ID or short code', yesNo(africasTalking.senderIdSet)],
          ['Secret for callbacks', yesNo(africasTalking.webhookTokenSet)],
        ]} />
        <div className="mt-4 space-y-3">
          <Button icon={PlugZap} disabled={!africasTalking.configured} busy={test.isPending} onClick={() => test.mutate()}>Test connection</Button>
          {!africasTalking.configured && <p className="text-[0.9375rem] text-muted">Add the API key first. The steps are in docs/AFRICAS_TALKING_SETUP.md.</p>}
          {test.data && <Notice tone={test.data.ok ? 'good' : 'bad'}>{test.data.message}</Notice>}
          {test.isError && <Notice tone="bad">{errorMessage(test.error)}</Notice>}
        </div>
      </Panel>
      <Panel title="Callback addresses" description="Enter these in your Africa's Talking account, under SMS." className="lg:col-span-2">
        <div className="space-y-4">
          <Address label="Incoming messages" name="at-incoming" />
          <Address label="Delivery reports" name="at-delivery" />
          <p className="text-[0.9375rem] text-muted">TOKEN stands for a secret that is not shown here. To get both addresses complete, run "npm run sms:callbacks" on the computer with the .env file.</p>
        </div>
      </Panel>
      <Health cronSecretSet={status.data.cronSecretSet} />
    </div>
  )
}

function Address({ label, name }: { label: string; name: string }) {
  const toast = useToast()
  const url = `${env.supabaseUrl}/functions/v1/${name}?token=TOKEN`
  return (
    <div>
      <p className="font-semibold text-ink">{label}</p>
      <div className="mt-1 flex items-center gap-1 rounded-md border border-line bg-sunken pl-3">
        <code className="min-w-0 flex-1 py-2 text-[0.875rem] break-all text-ink">{url}</code>
        <IconButton icon={Copy} label={`Copy the address for ${label.toLowerCase()}`} onClick={() => void copyText(url).then(() => toast.success('Copied.'), () => toast.error('Copying did not work. Please select the text.'))} />
      </div>
    </div>
  )
}

function Health({ cronSecretSet }: { cronSecretSet: boolean }) {
  const scheduler = useSchedulerStatus()
  const live = useLiveStatus()
  const { data } = scheduler
  const working = Boolean(data?.scheduled && data.active && data.secrets_ready && cronSecretSet)
  const lastRun = !data?.last_run_at ? 'No run yet' : formatWhen(data.last_run_at) + (data.last_run_status === 'succeeded' ? '' : `, ${data.last_run_status}`)
  const unknown = scheduler.error ? <Status label="Not known" tone="warn" /> : 'Checking'
  const items: [string, ReactNode][] = [
    ['Database', data ? <Status key="db" label="Connected" tone="good" /> : unknown],
    ['Live updates', live === 'connecting' ? 'Checking' : <Status key="live" {...(live === 'live' ? { label: 'Connected', tone: 'good' } : { label: 'Refreshing every 30 seconds', tone: 'warn' })} />],
    ['Reminder scheduler', data ? <Status key="cron" label={working ? 'Running every five minutes' : 'Not ready'} tone={working ? 'good' : 'bad'} /> : unknown],
    ['Last run of the scheduler', data ? lastRun : unknown],
  ]
  return (
    <Panel title="System health" className="lg:col-span-2">
      <Details columns="two" items={items} />
      {data && !working && (
        <div className="mt-4">
          <Notice tone="warn" title="Automatic reminders cannot be sent">
            {!data.scheduled || !data.active ? 'The scheduled job is missing or switched off. Apply the database migrations again.' : 'The secret of the scheduler is missing. Follow the step "Secrets" in docs/DEPLOYMENT.md.'}
          </Notice>
        </div>
      )}
      {data?.last_run_status && data.last_run_status !== 'succeeded' && data.last_run_message && <p className="mt-3 text-[0.9375rem] text-bad">{data.last_run_message}</p>}
    </Panel>
  )
}
