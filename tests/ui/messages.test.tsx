import { act, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Conversation } from '@/features/messages/conversation'
import type { ConversationMessage } from '@/features/messages/api'
import { MessageStatus } from '@/features/messages/message-marks'
import SimulatorPage from '@/features/messages/simulator-page'
import { AppError, NO_ANSWER } from '@/lib/errors'
import * as labels from '@/lib/labels'
import { answer, callsTo, sent } from './fake-supabase'
import { show } from './render'

const message = (values: Partial<ConversationMessage>) => ({
  id: crypto.randomUUID(), direction: 'outbound', body: 'Hello', status: 'submitted', provider: 'africastalking', kind: 'reply', created_at: '2027-01-04T07:00:00Z',
  error_message: null, ...values,
}) as ConversationMessage

describe('the status of a message', () => {
  it('is never better than what is known', () => {
    expect(labels.messageStatus.submitted.label).toBe('Accepted by provider')
    expect(labels.messageStatus.submitted.explanation).toContain('does not mean that it has arrived')
    const delivered = Object.entries(labels.messageStatus).filter(([, { label }]) => /deliver/i.test(label)).map(([status]) => status)
    expect(delivered).toEqual(['delivered'])
  })

  it('says that consent stopped a message, also when the simulator would have carried it', () => {
    show(<><p><MessageStatus message={{ provider: 'simulator', status: 'blocked' }} /></p><p><MessageStatus message={{ provider: 'simulator', status: 'received' }} /></p></>)
    const [blocked, received] = screen.getAllByRole('paragraph') as [HTMLElement, HTMLElement]
    expect(blocked).toHaveTextContent(/^Blocked by consent$/)
    expect(received).toHaveTextContent('ReceivedSimulated')
  })

  it('stands next to every message, with the reason when it did not go out', () => {
    show(<Conversation messages={[
      message({ direction: 'inbound', body: 'STOP', status: 'received', kind: 'command' }),
      message({ body: 'A reply', status: 'submitted' }),
      message({ body: 'A reminder', status: 'blocked', kind: 'reminder', error_message: 'She opted out.' }),
      message({ body: 'From the simulator', status: 'simulated', provider: 'simulator' }),
      message({ body: null, status: 'delivered' }),
    ]} />)
    const [, reply, reminder, simulated, old] = screen.getAllByRole('listitem') as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement]
    expect(reply).toHaveTextContent('Accepted by provider')
    expect(reply).not.toHaveTextContent('Delivered')
    expect(reminder).toHaveTextContent('Blocked by consent')
    expect(reminder).toHaveTextContent('She opted out.')
    expect(simulated).toHaveTextContent('Simulated')
    expect(old).toHaveTextContent('Text deleted after the retention period')
  })
})

describe('the simulator', () => {
  const phone = '+254700000199'
  const open = () => show(<SimulatorPage />, { path: `/simulator?phone=${encodeURIComponent(phone)}` })

  it('sends one message at a time, and keeps what is typed meanwhile', async () => {
    answer('system_settings', { data: { demo_mode: true } })
    answer('message_logs', { data: [] })
    let finish: () => void = () => undefined
    answer('sms-simulator', () => new Promise((resolve) => { finish = () => resolve({ data: { command: 'MENU' } }) }))
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'MENU' }))
    expect(await screen.findByText('Sending…')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '1' }))
    const input = screen.getByLabelText('Message from this phone')
    await user.type(input, 'HELP{Enter}')
    expect(input).toHaveValue('HELP')
    expect(callsTo('sms-simulator')).toHaveLength(1)
    expect(sent(callsTo('sms-simulator')[0], 'invoke')).toEqual({ phone, text: 'MENU' })

    await act(async () => { finish(); await Promise.resolve() })
    await waitFor(() => expect(screen.queryByText('Sending…')).not.toBeInTheDocument())
    await user.type(input, '{Enter}')
    await waitFor(() => expect(callsTo('sms-simulator')).toHaveLength(2))
    expect(input).toHaveValue('')
  })

  it('says so when there is no answer, and looks whether the message arrived', async () => {
    answer('system_settings', { data: { demo_mode: true } })
    answer('message_logs', { data: [] })
    answer('sms-simulator', { error: new AppError(NO_ANSWER, 'TIMEOUT') })
    const { user } = open()
    const button = await screen.findByRole('button', { name: 'MENU' })
    await waitFor(() => expect(callsTo('message_logs').length).toBeGreaterThan(0))
    const before = callsTo('message_logs').length
    await user.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent('check whether it arrived')
    expect(callsTo('message_logs').length).toBeGreaterThan(before)
  })

  it('is closed when demonstration mode is off', async () => {
    answer('system_settings', { data: { demo_mode: false } })
    answer('message_logs', { data: [] })
    open()
    expect(await screen.findByText('The simulator is off')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Commands' })).getByRole('button', { name: 'MENU' })).toBeDisabled()
    expect(screen.getByLabelText('Message from this phone')).toBeDisabled()
  })
})
