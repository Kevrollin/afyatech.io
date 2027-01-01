import { Download } from 'lucide-react'
import { BarPanel, TimePanel } from '@/components/charts/chart-panel'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { ErrorState, LoadingPage, Notice } from '@/components/ui/feedback'
import { Figures } from '@/components/ui/figures'
import { FilterDate, FilterSelect } from '@/components/ui/toolbar'
import { useProfile } from '@/features/auth/session'
import { useFacilities } from '@/features/facilities/api'
import { formatDate, toDateInput } from '@/lib/format'
import { useListState } from '@/lib/hooks'
import * as labels from '@/lib/labels'
import { useReport } from './api'
import { download, labelled, periodProblem, presetRange, reportCsv, sum, timePoints } from './report-data'

const RECEIVED = { name: 'Received', color: 'var(--color-series-1)' }
const SENT = { name: 'Sent', color: 'var(--color-series-2)' }
const PRESETS = [{ value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }, { value: '365', label: 'Last 12 months' }, { value: 'custom', label: 'Own period' }]

export default function ReportsPage() {
  const profile = useProfile()
  const isAdmin = profile.role === 'admin'
  const { data: facilities = [] } = useFacilities()
  const today = toDateInput()
  const { values, set } = useListState({ period: '30', from: '', to: '', facility: '' })
  const custom = values.period === 'custom'
  const { from, to } = custom ? { from: values.from, to: values.to } : presetRange(Number(values.period) || 30, today)
  const problem = periodProblem(from, to)
  const { data: report, error, isLoadingError, isPending, isPlaceholderData, refetch } = useReport(problem ? '' : from, problem ? '' : to, values.facility)
  const facility = values.facility ? facilities.find(({ id }) => id === values.facility)?.name ?? 'One facility (name not loaded)' : isAdmin ? 'All facilities' : profile.facilityName ?? ''

  const choosePeriod = (period: string) => set(period === 'custom' ? { period, from, to } : { period, from: '', to: '' })

  return (
    <>
      <PageHeader
        title="Reports" description="Counts only. Reports never contain names, phone numbers or message texts."
        actions={<Button icon={Download} disabled={!report || Boolean(problem)} onClick={() => report && download(`afyatech-report-${from}-to-${to}.csv`, reportCsv(report, { from, to, facility }))}>Download CSV</Button>}
      />
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <FilterSelect label="Period" value={values.period} onChange={choosePeriod} choices={PRESETS} />
        {custom && <FilterDate label="First day" value={from} max={to || today} onChange={(value) => set({ from: value })} />}
        {custom && <FilterDate label="Last day" value={to} min={from || undefined} max={today} onChange={(value) => set({ to: value })} />}
        {isAdmin && <FilterSelect label="Facility" value={values.facility} onChange={(value) => set({ facility: value })} choices={[{ value: '', label: 'All facilities' }, ...facilities.map(({ id, name }) => ({ value: id, label: name }))]} />}
        {!problem && <p className="min-h-10.5 content-center text-muted">{formatDate(from)} to {formatDate(to)}</p>}
      </div>
      {problem ? <Notice tone="warn">{problem}</Notice>
        : isLoadingError ? <ErrorState error={error} onRetry={() => void refetch()} />
        : isPending ? <LoadingPage />
        : <Charts report={report} fading={isPlaceholderData} />}
    </>
  )
}

function Charts({ report, fading }: { report: NonNullable<ReturnType<typeof useReport>['data']>; fading: boolean }) {
  const messages = timePoints(report.messages_by_day, ({ inbound, outbound }) => [inbound, outbound])
  const registrations = timePoints(report.registrations_by_day, ({ count }) => [count])
  const outbound = report.outbound_by_status
  return (
    <div className={`space-y-5 transition-opacity ${fading ? 'opacity-60' : ''}`}>
      <div className="grid divide-line rounded-lg border border-line bg-white shadow-panel max-xl:divide-y xl:grid-cols-3 xl:divide-x">
        <Figures title="Mothers" items={[{ label: 'Registered', value: report.mothers_registered }, { label: 'In total', value: report.mothers_total }]} />
        <Figures title="Appointments" items={[
          { label: 'In the period', value: sum(report.appointments_by_status) }, { label: 'Completed', value: report.appointments_by_status.completed ?? 0 },
          { label: 'Missed', value: report.appointments_by_status.missed ?? 0 },
        ]} />
        <Figures title="Messages" items={[
          { label: 'Received', value: report.messages_by_day.reduce((total, day) => total + day.inbound, 0) },
          { label: 'Sent', value: report.messages_by_day.reduce((total, day) => total + day.outbound, 0) },
          { label: 'Blocked or failed', value: (outbound.failed ?? 0) + (outbound.blocked ?? 0) + (outbound.unknown ?? 0) },
        ]} />
      </div>
      <TimePanel title={`Messages by ${messages.period.toLowerCase()}`} points={messages.points} period={messages.period} series={[RECEIVED, SENT]} kind="line" empty="No messages in this period." />
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <div className="min-w-0 space-y-5">
          <TimePanel title={`New registrations by ${registrations.period.toLowerCase()}`} points={registrations.points} period={registrations.period} series={[{ name: 'Registrations', color: RECEIVED.color }]} kind="column" empty="No registrations in this period." />
          <BarPanel title="What mothers asked for" rows={labelled(report.commands, labels.command)} empty="No messages were received in this period." />
          <BarPanel title="Consent of active mothers" description="Today, whatever period is chosen." rows={labelled(report.mothers_by_consent, labels.consentStatus)} empty="No active mothers." />
        </div>
        <div className="min-w-0 space-y-5">
          <BarPanel title="What happened to outgoing messages" description="Simulated messages never left the system." rows={labelled(outbound, labels.messageStatus)} empty="No outgoing messages in this period." />
          <BarPanel title="Appointments by type" rows={labelled(report.appointments_by_type, labels.appointmentType)} empty="No appointments in this period." />
          <BarPanel title="Consent changes" description="Decisions recorded by staff and sent by SMS." rows={labelled(report.consent_events, labels.consentEvent)} empty="No changes in this period." />
          <BarPanel title="Language of outgoing messages" rows={labelled(report.message_languages, labels.language)} empty="No outgoing messages in this period." />
          <BarPanel title="Preferred language of active mothers" description="Today, whatever period is chosen." rows={labelled(report.mothers_by_language, labels.language)} empty="No active mothers." />
        </div>
      </div>
    </div>
  )
}
