import { describe, expect, it, vi } from 'vitest'
import { checkConnection, createAfricasTalkingProvider, describeReport, mapDeliveryStatus } from '@shared/providers/africastalking.ts'
import { simulatorProvider } from '@shared/providers/simulator.ts'

const config = { environment: 'sandbox', username: 'sandbox', apiKey: 'test-key' } as const
const answer = (body: unknown, status = 201) =>
  vi.fn<typeof fetch>(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }))
const recipient = (statusCode: number, status: string, messageId = 'ATXid_1') =>
  answer({ SMSMessageData: { Message: 'Sent to 1/1', Recipients: [{ statusCode, status, messageId, number: '+254700000101', cost: 'KES 0.8000' }] } })
const send = (fetcher: typeof fetch) => createAfricasTalkingProvider(config, fetcher).send({ to: '+254700000101', text: 'Hello & welcome' })

describe("Africa's Talking", () => {
  it('sends the request the API expects, with the key in a header only', async () => {
    const fetcher = recipient(101, 'Success')
    const provider = createAfricasTalkingProvider({ ...config, senderId: '21512' }, fetcher)
    await provider.send({ to: '+254700000101', text: 'Hello & welcome' })
    const [url, init] = fetcher.mock.calls[0]!
    expect(url).toBe('https://api.sandbox.africastalking.com/version1/messaging')
    expect(init!.headers).toMatchObject({ apikey: 'test-key', accept: 'application/json' })
    expect(Object.fromEntries(new URLSearchParams(init!.body as string))).toEqual({
      username: 'sandbox', to: '+254700000101', message: 'Hello & welcome', bulkSMSMode: '1', from: '21512',
    })
    expect(`${url}${init!.body}`).not.toContain('test-key')
  })

  it('uses the live address only when configured', async () => {
    const fetcher = recipient(101, 'Success')
    const live = createAfricasTalkingProvider({ ...config, environment: 'live' }, fetcher)
    await live.send({ to: '+254700000101', text: 'x' })
    expect(fetcher.mock.calls[0]![0]).toBe('https://api.africastalking.com/version1/messaging')
    expect([live.live, createAfricasTalkingProvider(config).live, simulatorProvider.live]).toEqual([true, false, false])
  })

  it('treats acceptance as submitted, never as delivered', async () => {
    expect(await send(recipient(101, 'Success'))).toEqual({ status: 'submitted', providerMessageId: 'ATXid_1', providerStatus: 'Success', retryable: false })
    expect((await send(recipient(102, 'Queued'))).status).toBe('queued')
  })

  it.each([
    [403, 'InvalidPhoneNumber', false], [406, 'UserInBlacklist', false], [402, 'InvalidSenderId', false],
    [405, 'InsufficientBalance', true], [500, 'InternalServerError', true], [501, 'GatewayError', true],
  ])('reports refusal %i %s with retryable %s', async (code, status, retryable) => {
    const result = await send(recipient(code, status, 'None'))
    expect(result).toMatchObject({ status: 'failed', providerStatus: status, retryable })
    expect(result.providerMessageId).toBeUndefined()
    expect(result.error).toBeTruthy()
  })

  it('handles refused keys, server errors and strange answers', async () => {
    expect(await send(answer('The supplied authentication is invalid', 401))).toMatchObject({ status: 'failed', providerStatus: 'HTTP 401', retryable: false })
    expect(await send(answer('Bad gateway', 502))).toMatchObject({ status: 'failed', retryable: true })
    expect(await send(answer('<html>', 201))).toMatchObject({ status: 'unknown', retryable: false })
    expect(await send(answer({ SMSMessageData: { Message: 'InvalidSenderId', Recipients: [] } }))).toMatchObject({ status: 'failed', error: 'InvalidSenderId' })
  })

  it('does not repeat a message after a timeout, but may after a refused connection', async () => {
    const timeout = vi.fn<typeof fetch>(async () => { throw new DOMException('timed out', 'TimeoutError') })
    expect(await send(timeout)).toMatchObject({ status: 'unknown', retryable: false })
    const offline = vi.fn<typeof fetch>(async () => { throw new TypeError('fetch failed') })
    expect(await send(offline)).toMatchObject({ status: 'failed', retryable: true })
  })

  it('reads delivery reports, with only "Success" as delivered', () => {
    expect(['Sent', 'Submitted', 'Buffered', 'Success', 'Rejected', 'Failed', 'Expired', 'Something'].map(mapDeliveryStatus))
      .toEqual(['sent', 'sent', 'sent', 'delivered', 'failed', 'failed', 'failed', 'unknown'])
  })

  it('tells staff in plain words why a message was not delivered', () => {
    expect(describeReport('Failed', 'DeliveryFailure', 'live')).toBe('The mobile network could not deliver the message and gave no reason.')
    expect(describeReport('Rejected', 'UserInBlackList', 'live')).toBe('This number has blocked messages from the sender.')
    expect(describeReport('AbsentSubscriber', '', 'live')).toBe('The phone was switched off or had no network coverage.')
    expect(describeReport('Failed', '', 'live')).toBe('Reported as Failed.')
    expect(describeReport('Failed', 'SomethingNew', 'live')).toBe('SomethingNew')
  })

  it('explains the failure that the sandbox reports for messages that did arrive', () => {
    expect(describeReport('Failed', 'DeliveryFailure', 'sandbox')).toMatch(/even for messages that arrive on the simulated phone/)
    expect(describeReport('Failed', 'UserDoesNotExist', 'sandbox')).toBe('The mobile network says that this number does not exist.')
  })

  it('checks the credentials without sending', async () => {
    const fetcher = answer({ UserData: { balance: 'KES 1.00' } }, 200)
    expect((await checkConnection(config, fetcher)).ok).toBe(true)
    expect(fetcher.mock.calls[0]![0]).toBe('https://api.sandbox.africastalking.com/version1/user?username=sandbox')
    expect((await checkConnection(config, answer('no', 401))).ok).toBe(false)
  })
})

it('marks simulated messages as simulated', async () => {
  expect(await simulatorProvider.send({ to: '+254700000101', text: 'x' })).toEqual({ status: 'simulated', retryable: false })
})
