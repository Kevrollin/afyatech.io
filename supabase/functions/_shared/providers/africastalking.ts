import type { MessageStatus } from '../domain.ts'
import type { SendResult, SmsProvider } from './types.ts'

export interface AfricasTalkingConfig {
  environment: 'sandbox' | 'live'
  username: string
  apiKey: string
  /** Short code or sender ID. Optional in the sandbox. */
  senderId?: string
}

const HOSTS = {
  sandbox: 'https://api.sandbox.africastalking.com',
  live: 'https://api.africastalking.com',
}
const TIMEOUT_MS = 15_000

/** Recipient status codes for an accepted message. */
const ACCEPTED: Record<number, 'submitted' | 'queued'> = { 100: 'submitted', 101: 'submitted', 102: 'queued' }
/** InsufficientBalance, InternalServerError, GatewayError, RejectedByGateway: may work later. */
const TEMPORARY = new Set([405, 500, 501, 502])

interface SendResponse {
  SMSMessageData?: {
    Message?: string
    Recipients?: { statusCode?: number; status?: string; messageId?: string }[]
  }
}

export function createAfricasTalkingProvider(config: AfricasTalkingConfig, fetcher: typeof fetch = fetch): SmsProvider {
  return {
    name: 'africastalking',
    live: config.environment === 'live',

    async send({ to, text }): Promise<SendResult> {
      const form = new URLSearchParams({ username: config.username, to, message: text, bulkSMSMode: '1' })
      if (config.senderId) form.set('from', config.senderId)

      let response: Response
      try {
        response = await fetcher(`${HOSTS[config.environment]}/version1/messaging`, {
          method: 'POST',
          headers: { apikey: config.apiKey, accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        })
      } catch (error) {
        // After a timeout the message may have gone out, so it is not sent again automatically.
        if (error instanceof DOMException && error.name === 'TimeoutError') {
          return { status: 'unknown', error: "No answer from Africa's Talking in time.", retryable: false }
        }
        return { status: 'failed', error: "Could not reach Africa's Talking.", retryable: true }
      }

      const body = await response.text()
      if (!response.ok) {
        const authFailed = response.status === 401 || response.status === 403
        return {
          status: 'failed',
          providerStatus: `HTTP ${response.status}`,
          error: authFailed ? "Africa's Talking refused the API key or username." : body.slice(0, 200) || 'Request refused.',
          retryable: response.status >= 500 || response.status === 429,
        }
      }

      let data: SendResponse['SMSMessageData']
      try {
        data = (JSON.parse(body) as SendResponse).SMSMessageData
      } catch {
        return { status: 'unknown', error: "Africa's Talking gave an answer that could not be read.", retryable: false }
      }

      const recipient = data?.Recipients?.[0]
      // Problems with the whole request, such as an invalid sender ID, come back without recipients.
      if (!recipient) return { status: 'failed', error: data?.Message?.slice(0, 200) ?? 'Request refused.', retryable: false }

      const code = Number(recipient.statusCode)
      const accepted = ACCEPTED[code]
      if (accepted) {
        return { status: accepted, providerMessageId: recipient.messageId, providerStatus: recipient.status, retryable: false }
      }
      return {
        status: 'failed',
        // "None" is what the API gives for a message it did not accept.
        providerMessageId: recipient.messageId === 'None' ? undefined : recipient.messageId,
        providerStatus: recipient.status,
        error: describeFailure(recipient.status) ?? `Refused with code ${code}.`,
        retryable: TEMPORARY.has(code),
      }
    },
  }
}

const FAILURES: Record<string, string> = {
  InvalidSenderId: 'The sender ID is not valid for this account.',
  InvalidPhoneNumber: 'The phone number is not valid.',
  UnsupportedNumberType: 'This type of number is not supported.',
  InsufficientBalance: "The Africa's Talking account has no balance left.",
  UserInBlacklist: 'This number has blocked messages from the sender.',
  UserInBlackList: 'This number has blocked messages from the sender.',
  CouldNotRoute: 'No route to the mobile network of this number.',
  RiskHold: "Held back by Africa's Talking for review.",
  // Only in delivery reports, as a status or as the reason for one.
  AbsentSubscriber: 'The phone was switched off or had no network coverage.',
  Expired: 'The mobile network discarded the message.',
  UserIsInactive: 'The mobile network says that this number is not active.',
  UserAccountSuspended: 'The mobile network has suspended this number.',
  UserDoesNotExist: 'The mobile network says that this number does not exist.',
  NotNetworkSubcriber: 'This number does not belong to the mobile network that was tried.', // spelled like this by the API
  DeliveryFailure: 'The mobile network could not deliver the message and gave no reason.',
}
const describeFailure = (status?: string) => (status ? (FAILURES[status] ?? status) : undefined)

/**
 * Delivery report statuses. "Success" is the only one that confirms arrival on the handset.
 * "Sent", "Submitted" and "Buffered" mean that the mobile network has the message.
 */
const REPORTS: Record<string, MessageStatus> = {
  sent: 'sent', submitted: 'sent', buffered: 'sent',
  success: 'delivered',
  rejected: 'failed', failed: 'failed', expired: 'failed', absentsubscriber: 'failed',
}

export function mapDeliveryStatus(status: string): MessageStatus {
  return REPORTS[status.toLowerCase()] ?? 'unknown'
}

/** Why a message was not delivered, in words for staff. */
export function describeReport(status: string, reason: string, environment: AfricasTalkingConfig['environment']): string {
  // Seen for every message in the sandbox, a minute after it had appeared on the simulated phone.
  if (reason === 'DeliveryFailure' && environment === 'sandbox') {
    return "Not delivered, according to Africa's Talking. Its sandbox reports this even for messages that arrive on the simulated phone."
  }
  return FAILURES[reason] ?? FAILURES[status] ?? (reason || `Reported as ${status}.`)
}

/** Checks the username and API key without sending anything. */
export async function checkConnection(config: AfricasTalkingConfig, fetcher: typeof fetch = fetch): Promise<{ ok: boolean; message: string }> {
  try {
    const response = await fetcher(`${HOSTS[config.environment]}/version1/user?username=${encodeURIComponent(config.username)}`, {
      headers: { apikey: config.apiKey, accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (response.ok) return { ok: true, message: "Africa's Talking accepted the username and API key." }
    if (response.status === 401 || response.status === 403) {
      return { ok: false, message: "Africa's Talking refused the username or API key." }
    }
    return { ok: false, message: `Africa's Talking answered with HTTP ${response.status}.` }
  } catch {
    return { ok: false, message: "Could not reach Africa's Talking." }
  }
}
