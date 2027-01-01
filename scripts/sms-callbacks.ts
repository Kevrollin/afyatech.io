// Shows the two addresses to enter in the Africa's Talking account, complete with their secret.
//   npm run sms:callbacks
import { fail, loadEnv, required } from './lib.ts'

loadEnv()
const token = required('AT_WEBHOOK_TOKEN')
if (token.length < 32) fail('AT_WEBHOOK_TOKEN must be a random value of at least 32 characters.')
const address = (name: string) => `${required('VITE_SUPABASE_URL').replace(/\/$/, '')}/functions/v1/${name}?token=${encodeURIComponent(token)}`

console.log(`
Enter these addresses in your Africa's Talking account, under SMS > SMS Callback URLs.
They contain a secret: do not share them, and do not show them in a presentation.

Incoming messages
  ${address('at-incoming')}

Delivery reports
  ${address('at-delivery')}
`)
