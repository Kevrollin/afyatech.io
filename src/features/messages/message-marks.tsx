import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { SimulatedTag, Status } from '@/components/ui/status'
import * as labels from '@/lib/labels'
import type { MessageRow } from './api'

export const Direction = ({ message }: { message: Pick<MessageRow, 'direction'> }) => message.direction === 'inbound'
  ? <ArrowDownLeft className="mt-0.5 size-4.5 shrink-0 text-accent" role="img" aria-label="Incoming" />
  : <ArrowUpRight className="mt-0.5 size-4.5 shrink-0 text-muted" role="img" aria-label="Outgoing" />

/** What is known about a message. One that consent stopped is shown as blocked, also in the simulator. */
export function MessageStatus({ message }: { message: Pick<MessageRow, 'provider' | 'status'> }) {
  if (message.provider === 'simulator' && (message.status === 'simulated' || message.status === 'received')) {
    return <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">{message.status === 'received' && 'Received'}<SimulatedTag /></span>
  }
  return <Status {...labels.messageStatus[message.status]} />
}
