import { check, type Db, unwrap } from './db.ts'
import type { MessageStatus, Settings } from './domain.ts'
import { createMessageLog, sendSms } from './outbound.ts'
import { normaliseSender } from './phone.ts'
import type { SmsProvider } from './providers/types.ts'
import { type Command, parseCommand } from './sms/commands.ts'
import { converse } from './sms/engine.ts'
import { createConversationStore, sendableReviewStates } from './store.ts'

/** A phone that answers automatically could otherwise keep the conversation going for ever. */
const MAX_MESSAGES_IN_TEN_MINUTES = 30

export interface InboundSms {
  from: string
  text: string
  providerMessageId: string
  /** Technical details for troubleshooting. Never the text itself. */
  metadata?: Record<string, string>
  /** The staff member who used the simulator. */
  sentBy?: string
}

export interface InboundResult {
  duplicate: boolean
  messageId: string
  command: Command
  replies: { messageId: string; text: string; status: MessageStatus }[]
}

/**
 * Handles one incoming SMS from start to finish. The simulator and the Africa's Talking webhook both
 * end up here. The only difference between them is the provider that carries the reply.
 */
export async function receiveSms(admin: Db, provider: SmsProvider, settings: Settings, sms: InboundSms): Promise<InboundResult> {
  const now = new Date()
  const phone = normaliseSender(sms.from)
  const { command } = parseCommand(sms.text)

  const event = unwrap(await admin.rpc('register_inbound_sms', {
    p_provider: provider.name, p_dedupe_key: sms.providerMessageId, p_provider_message_id: sms.providerMessageId,
    p_phone: phone, p_body: sms.text, p_command: command, p_payload: sms.metadata ?? {}, p_sent_by: sms.sentBy,
  }).single())

  const result: InboundResult = { duplicate: !event.is_new, messageId: event.message_id, command, replies: [] }
  if (result.duplicate) return result

  const finish = async (status: 'processed' | 'failed', error?: string) =>
    check(await admin.from('webhook_events')
      .update({ status, error: error?.slice(0, 500) ?? null, processed_at: new Date().toISOString() }).eq('id', event.event_id))

  try {
    if (event.recent_count > MAX_MESSAGES_IN_TEN_MINUTES) {
      await finish('processed', 'No reply: too many messages from this number in a short time.')
      return result
    }
    const store = createConversationStore(admin, {
      now, inboundMessageId: event.message_id, reviewStates: sendableReviewStates(settings, provider.live),
    })
    const { replies } = await converse({ phone, text: sms.text, now }, store, settings)
    const log = createMessageLog(admin)
    for (const reply of replies) {
      const sent = await sendSms({
        to: phone, text: reply.text, kind: 'reply', motherId: event.mother_id ?? null, language: reply.language,
        templateId: reply.templateId, appointmentId: reply.appointmentId, replyToId: event.message_id, sentBy: sms.sentBy,
      }, provider, log)
      result.replies.push({ messageId: sent.messageId, text: reply.text, status: sent.status })
    }
    await finish('processed')
    return result
  } catch (error) {
    // Marked as failed, so that a repeat from the provider is processed instead of ignored.
    await finish('failed', error instanceof Error ? error.message : 'Unknown error')
    throw error
  }
}
