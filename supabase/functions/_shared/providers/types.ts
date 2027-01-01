import type { MessageStatus, ProviderName } from '../domain.ts'

export interface SendResult {
  /** 'submitted' means that the provider accepted the request. It never means delivered. */
  status: Extract<MessageStatus, 'simulated' | 'submitted' | 'queued' | 'failed' | 'unknown'>
  providerMessageId?: string
  /** The provider's own wording, kept for troubleshooting. */
  providerStatus?: string
  error?: string
  /** Whether the same message may safely be sent again: the failure is temporary and nothing went out. */
  retryable: boolean
}

export interface SmsProvider {
  readonly name: ProviderName
  /** True only when messages reach real phones. */
  readonly live: boolean
  send(message: { to: string; text: string }): Promise<SendResult>
}
