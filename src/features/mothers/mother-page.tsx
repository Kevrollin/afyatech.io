import { CalendarPlus, Send, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router'
import { formatPhone } from '@shared/phone.ts'
import { PageHeader } from '@/components/layout/page-header'
import { Button, ButtonLink } from '@/components/ui/button'
import { EmptyState, ErrorState, LoadingPage, Notice } from '@/components/ui/feedback'
import { Panel } from '@/components/ui/panel'
import { Status } from '@/components/ui/status'
import { AppointmentActions } from '@/features/appointments/appointment-actions'
import { AppointmentForm } from '@/features/appointments/appointment-form'
import { ReminderNote } from '@/features/appointments/reminder-note'
import { useConversation } from '@/features/messages/api'
import { ConversationBox } from '@/features/messages/conversation-box'
import { SendMessageDialog } from '@/features/messages/send-message-dialog'
import { formatDate, formatRelativeDay, formatTime, isNearToday } from '@/lib/format'
import * as labels from '@/lib/labels'
import { type MotherDetail, useMother } from './api'
import { ConsentPanel } from './consent-panel'
import { DetailsPanel, EditMotherDialog } from './mother-details'
import { PregnancyPanel } from './pregnancy-panel'

const BACK = { to: '/mothers', label: 'Mothers' }

export default function MotherPage() {
  const { id = '' } = useParams()
  const { data: mother, error, isLoadingError, isPending, refetch } = useMother(id)
  if (isLoadingError) return <><PageHeader title="Mother" back={BACK} /><ErrorState error={error} onRetry={() => void refetch()} /></>
  if (isPending) return <LoadingPage />
  if (!mother) {
    return (
      <>
        <PageHeader title="Mother" back={BACK} />
        <Panel><EmptyState title="This record was not found" action={<ButtonLink to="/mothers">All mothers</ButtonLink>}>It may belong to another facility.</EmptyState></Panel>
      </>
    )
  }
  return <Profile mother={mother} />
}

function Profile({ mother }: { mother: MotherDetail }) {
  const [open, setOpen] = useState<'book' | 'edit' | 'send' | null>(null)
  const close = () => setOpen(null)
  const active = mother.status === 'active'
  return (
    <>
      <PageHeader
        title={mother.full_name} back={BACK} description={<>{formatPhone(mother.phone)}, {mother.facility?.name}</>}
        actions={active && (
          <>
            <Button icon={Send} onClick={() => setOpen('send')}>Send message</Button>
            <Button variant="primary" icon={CalendarPlus} onClick={() => setOpen('book')}>Book appointment</Button>
          </>
        )}
      />
      {!active && <div className="mb-5"><Notice tone="warn" title="This record is inactive">No appointments can be booked and no messages are sent. Mark the record as active to continue.</Notice></div>}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_21.5rem] lg:items-start">
        <div className="min-w-0 space-y-5">
          <AppointmentsPanel mother={mother} />
          <MessagesPanel mother={mother} />
        </div>
        <div className="grid gap-5 md:max-lg:grid-cols-2 md:max-lg:items-start">
          <PregnancyPanel mother={mother} />
          <ConsentPanel mother={mother} />
          <div className="md:max-lg:col-span-2"><DetailsPanel mother={mother} onEdit={() => setOpen('edit')} /></div>
        </div>
      </div>
      {open === 'book' && <AppointmentForm mother={mother} activePregnancyId={mother.pregnancies.find(({ status }) => status === 'active')?.id} onClose={close} />}
      {open === 'edit' && <EditMotherDialog mother={mother} onClose={close} />}
      {open === 'send' && <SendMessageDialog mother={mother} onClose={close} />}
    </>
  )
}

const SHOWN = 6

function AppointmentsPanel({ mother }: { mother: MotherDetail }) {
  const [all, setAll] = useState(false)
  const now = new Date().toISOString()
  // What comes next stands on top, in the order in which it happens. History follows, latest first.
  const isNext = ({ status, scheduled_at }: MotherDetail['appointments'][number]) => status === 'scheduled' && new Date(scheduled_at).toISOString() > now
  const sorted = [...mother.appointments.filter(isNext).reverse(), ...mother.appointments.filter((appointment) => !isNext(appointment))]
  const shown = all ? sorted : sorted.slice(0, SHOWN)
  return (
    <Panel title="Appointments" padded={false}>
      {shown.length === 0 ? <EmptyState title="No appointments yet">Book the first one to have a reminder planned automatically.</EmptyState> : (
        <ul className="divide-y divide-line">
          {shown.map((appointment) => (
            <li key={appointment.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1 basis-64">
                <p className="font-semibold text-ink">{formatRelativeDay(appointment.scheduled_at)}, {formatTime(appointment.scheduled_at)}</p>
                <p>
                  {labels.appointmentType[appointment.type]}{isNearToday(appointment.scheduled_at) && `, ${formatDate(appointment.scheduled_at)}`}
                  {appointment.facility_id !== mother.facility_id && `, ${appointment.facility?.name}`}
                </p>
                {appointment.notes && <p className="text-[0.9375rem] text-muted">{appointment.notes}</p>}
                {appointment.cancel_reason && <p className="text-[0.9375rem] text-muted">Reason: {appointment.cancel_reason}</p>}
                {appointment.status === 'scheduled' && <p className="text-[0.9375rem] text-muted">Reminder: <ReminderNote appointment={appointment} consent={mother.consent_status} /></p>}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <Status {...labels.appointmentStatus[appointment.status]} />
                {mother.status === 'active' && <AppointmentActions appointment={appointment} mother={mother} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {sorted.length > SHOWN && !all && <div className="border-t border-line px-4 py-2 sm:px-5"><Button size="sm" variant="quiet" className="-ml-3" onClick={() => setAll(true)}>Show all {sorted.length}</Button></div>}
    </Panel>
  )
}

function MessagesPanel({ mother }: { mother: MotherDetail }) {
  const { data, error, isLoadingError, isPending, refetch } = useConversation('mother_id', mother.id, 30)
  return (
    <Panel title="Messages" padded={false} action={<ButtonLink size="sm" variant="quiet" className="-mr-3" icon={Smartphone} to={`/simulator?mother=${mother.id}`}>Open in simulator</ButtonLink>}>
      {isLoadingError ? <div className="p-5"><ErrorState error={error} onRetry={() => void refetch()} /></div>
        : isPending ? <LoadingPage />
        : data.length === 0 ? <EmptyState title="No messages yet">Everything she sends and receives appears here.</EmptyState>
        : <ConversationBox messages={data} label="Messages" className="max-h-[32rem] rounded-b-lg" />}
    </Panel>
  )
}
