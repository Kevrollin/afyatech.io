import { expect, it } from 'vitest'
import { anonymous, as, call, live, type UserName } from './client'

interface Change { phone?: string; fields: number }

/** Collects what somebody receives over the live connection. */
async function listen(user: UserName | null) {
  const client = user ? as(user) : anonymous()
  if (user) await client.realtime.setAuth(live.users[user].token)
  const received: Change[] = []
  const channel = client.channel(`test-${user ?? 'anonymous'}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_logs' }, (change) =>
      received.push({ phone: (change.new as { phone?: string }).phone, fields: Object.keys(change.new).length }))
  await new Promise<void>((resolve, reject) => {
    channel.subscribe((status, error) => {
      if (status === 'SUBSCRIBED') resolve()
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(error ?? new Error(status))
    })
  })
  return { received, close: () => client.removeChannel(channel) }
}

it('live updates carry a message to the facility of the mother and to nobody else', async () => {
  const [a, b, nobody] = await Promise.all([listen('workerA'), listen('workerB'), listen(null)])
  try {
    // The subscription is active a moment after it is confirmed.
    await new Promise((resolve) => setTimeout(resolve, 3000))
    await Promise.all([
      call('sms-simulator', { phone: live.motherA.phone, text: 'MENU' }, { user: 'workerA' }),
      call('sms-simulator', { phone: live.motherB.phone, text: 'MENU' }, { user: 'workerB' }),
    ])
    // Other tests run at the same time at facility A, so there may be more than the two of each.
    const seen = (changes: Change[], phone: string) => changes.filter((change) => change.phone === phone).length
    await expect.poll(() => [seen(a.received, live.motherA.phone), seen(b.received, live.motherB.phone)], { timeout: 20_000 }).toEqual([2, 2])
    expect(b.received).toHaveLength(2)
    expect(seen(a.received, live.motherB.phone)).toBe(0)
    // Without signing in, no content arrives.
    expect(nobody.received.reduce((sum, change) => sum + change.fields, 0)).toBe(0)
  } finally {
    await Promise.all([a.close(), b.close(), nobody.close()])
  }
})
