import { type AfricasTalkingConfig, createAfricasTalkingProvider } from './africastalking.ts'
import { simulatorProvider } from './simulator.ts'
import type { SmsProvider } from './types.ts'

export type { SendResult, SmsProvider } from './types.ts'

type Env = (name: string) => string | undefined

/** Null while the API key is missing. The simulator keeps working without it. */
export function africasTalkingConfig(env: Env): AfricasTalkingConfig | null {
  const apiKey = env('AT_API_KEY')?.trim()
  const username = env('AT_USERNAME')?.trim()
  if (!apiKey || !username) return null
  return {
    apiKey, username,
    // Anything but an explicit "live" stays in the sandbox.
    environment: env('AT_ENV')?.trim() === 'live' ? 'live' : 'sandbox',
    senderId: env('AT_SENDER_ID')?.trim() || undefined,
  }
}

/** The provider for messages that the system starts itself: reminders and messages from staff. */
export function outboundProvider(env: Env): SmsProvider {
  if (env('SMS_PROVIDER')?.trim() !== 'africastalking') return simulatorProvider
  const config = africasTalkingConfig(env)
  // Falling back to the simulator here would hide that nothing is being sent.
  if (!config) throw new Error("SMS_PROVIDER is africastalking, but AT_USERNAME or AT_API_KEY is missing.")
  return createAfricasTalkingProvider(config)
}
