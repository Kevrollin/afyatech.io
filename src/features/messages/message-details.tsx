import { Link } from 'react-router'
import { formatPhone } from '@shared/phone.ts'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, LoadingPage } from '@/components/ui/feedback'
import { Details } from '@/components/ui/panel'
import { SimulatedTag, Status } from '@/components/ui/status'
import { formatDateTime } from '@/lib/format'
import * as labels from '@/lib/labels'
import { useConversation, useMessage } from './api'
import { Conversation } from './conversation'

export function MessageDetails({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: message, error, isLoadingError, isPending, refetch } = useMessage(id)
  const conversation = useConversation('phone', message?.phone, 12)

  return (
    <Dialog title="Message" onClose={onClose} wide readOnly>
      {isLoadingError ? <ErrorState error={error} onRetry={() => void refetch()} />
        : isPending ? <LoadingPage />
        : !message ? <EmptyState title="This message was not found" />
        : (
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <div className="space-y-4">
              <div>
                <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                  <Status {...labels.messageStatus[message.status]} />
                  {message.provider === 'simulator' && message.status !== 'simulated' && <SimulatedTag />}
                </p>
                <p className="mt-1 text-[0.9375rem] text-muted">
                  {message.provider === 'simulator' && message.direction === 'inbound' ? 'Typed in the simulator. No SMS was received.' : labels.messageStatus[message.status].explanation}
                </p>
                {message.error_message && <p className="mt-1 text-bad">{message.error_message}</p>}
              </div>
              <Details items={[
                [message.direction === 'inbound' ? 'From' : 'To', message.mother
                  ? <><Link to={`/mothers/${message.mother.id}`} className="link">{message.mother.full_name}</Link>, {formatPhone(message.phone)}</>
                  : <>{formatPhone(message.phone)} <span className="text-muted">(not registered)</span></>],
                [message.direction === 'inbound' ? 'Received' : 'Created', formatDateTime(message.created_at)],
                ['Type', labels.messageKind[message.kind]],
                ...(message.command ? [['Recognised as', labels.command[message.command] ?? message.command] as [string, string]] : []),
                ...(message.template ? [['Health content', message.template.title] as [string, string]] : []),
                ...(message.staff ? [[message.kind === 'staff_message' ? 'Sent by' : 'Started by', message.staff.full_name] as [string, string]] : []),
                ...(message.segments ? [['Length', `${message.segments} SMS ${message.segments === 1 ? 'part' : 'parts'}, ${labels.language[message.language ?? 'en']}`] as [string, string]] : []),
                ...(message.delivered_at ? [['Delivery confirmed', formatDateTime(message.delivered_at)] as [string, string]] : []),
                ['Channel', labels.provider[message.provider]],
                ...(message.provider_status ? [['Provider status', message.provider_status] as [string, string]] : []),
                ...(message.provider === 'africastalking' && message.provider_message_id ? [['Provider message ID', <code key="id" className="text-[0.875rem] break-all">{message.provider_message_id}</code>] as [string, React.ReactNode]] : []),
              ]} />
            </div>
            <div className="rounded-lg bg-sunken px-4 py-3">
              <h3 className="mb-2 text-[1rem]">Conversation</h3>
              {conversation.data ? <Conversation messages={conversation.data} highlight={message.id} />
                : conversation.isLoadingError ? <ErrorState error={conversation.error} onRetry={() => void conversation.refetch()} /> : <LoadingPage />}
            </div>
          </div>
        )}
    </Dialog>
  )
}
