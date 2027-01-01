import { type Db, unwrap } from './db.ts'
import type { Language, MessageKind, MessageStatus, ProviderName } from './domain.ts'
import type { SendResult, SmsProvider } from './providers/types.ts'
import { countSegments, toSmsText } from './sms/encoding.ts'

export interface OutboundMessage {
  to: string
  text: string
  kind: Exclude<MessageKind, 'command'>
  motherId: string | null
  language: Language
  templateId?: string
  appointmentId?: string
  replyToId?: string
  sentBy?: string
}

export interface MessageLog {
  create(message: OutboundMessage & { provider: ProviderName; status: 'queued' | 'blocked'; reason?: string }): Promise<string>
  /** Saves the provider's answer. Gives the status after any delivery report that was already waiting. */
  recordResult(messageId: string, result: SendResult): Promise<MessageStatus>
}

export interface SentMessage {
  messageId: string
  status: MessageStatus
  error?: string
  retryable: boolean
}

/** The one way out of the system: every message is saved before it is handed to the provider. */
export async function sendSms(message: OutboundMessage, provider: SmsProvider, log: MessageLog): Promise<SentMessage> {
  const text = toSmsText(message.text)
  const messageId = await log.create({ ...message, text, provider: provider.name, status: 'queued' })
  const result = await provider.send({ to: message.to, text })
  const status = await log.recordResult(messageId, result)
  return { messageId, status, error: result.error, retryable: result.retryable }
}

export function createMessageLog(admin: Db): MessageLog {
  return {
    async create(message) {
      const row = unwrap(await admin.from('message_logs').insert({
        direction: 'outbound', kind: message.kind, provider: message.provider, status: message.status,
        mother_id: message.motherId, phone: message.to, body: message.text, language: message.language,
        segments: countSegments(message.text), template_id: message.templateId, appointment_id: message.appointmentId,
        reply_to_id: message.replyToId, sent_by: message.sentBy, error_message: message.reason,
      }).select('id').single())
      return row.id
    },
    async recordResult(messageId, result) {
      return unwrap(await admin.rpc('record_send_result', {
        p_message_id: messageId, p_status: result.status, p_provider_message_id: result.providerMessageId,
        p_provider_status: result.providerStatus, p_error_message: result.error,
      }))
    },
  }
}
