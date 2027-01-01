import type { SmsProvider } from './types.ts'

/** Never contacts anyone. The status says so, everywhere the message is shown. */
export const simulatorProvider: SmsProvider = {
  name: 'simulator',
  live: false,
  send: () => Promise.resolve({ status: 'simulated', retryable: false }),
}
