import { SimulatedTag } from '@/components/ui/status'
import { formatRelativeDay, formatTime, toDateInput } from '@/lib/format'
import * as labels from '@/lib/labels'
import type { ConversationMessage } from './api'

/** Messages with one phone number. The mother writes on the left, the system answers on the right. */
export function Conversation({ messages, highlight }: { messages: ConversationMessage[]; highlight?: string }) {
  return (
    <ol className="space-y-3">
      {messages.map((message, index) => {
        const day = toDateInput(message.created_at)
        const newDay = index === 0 || day !== toDateInput(messages[index - 1]!.created_at)
        const inbound = message.direction === 'inbound'
        const problem = message.status === 'failed' || message.status === 'blocked' || message.status === 'unknown'
        return (
          <li key={message.id}>
            {newDay && <p className="pt-1 pb-2 text-center text-[0.875rem] text-muted">{formatRelativeDay(message.created_at)}</p>}
            <div className={`flex flex-col ${inbound ? 'items-start' : 'items-end'}`}>
              <span className="sr-only">{inbound ? 'From the mother' : labels.messageKind[message.kind]}</span>
              <p className={`max-w-[85%] rounded-lg px-3.5 py-2 break-words whitespace-pre-line ${
                inbound ? 'rounded-bl-none border border-line bg-white text-ink'
                : problem ? 'rounded-br-none border border-dashed border-edge bg-white text-muted'
                : 'rounded-br-none bg-accent-soft text-ink'
              } ${highlight === message.id ? 'ring-2 ring-accent' : ''}`}
              >
                {message.body ?? <em className="text-muted">Text deleted after the retention period</em>}
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.875rem] text-muted">
                <span>{formatTime(message.created_at)}</span>
                {!inbound && message.kind !== 'reply' && <span>{labels.messageKind[message.kind]}</span>}
                {message.status === 'simulated' || (inbound && message.provider === 'simulator')
                  ? <SimulatedTag />
                  : <span className={problem ? 'font-medium text-bad' : ''}>{labels.messageStatus[message.status].label}</span>}
              </p>
              {!inbound && message.error_message && <p className="max-w-[85%] text-right text-[0.875rem] text-muted">{message.error_message}</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
