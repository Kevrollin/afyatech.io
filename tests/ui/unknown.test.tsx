import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import FacilitiesPage from '@/features/facilities/facilities-page'
import { MessageDetails } from '@/features/messages/message-details'
import { SendMessageDialog } from '@/features/messages/send-message-dialog'
import type { MotherDetail } from '@/features/mothers/api'
import { EditMotherDialog } from '@/features/mothers/mother-details'
import OverviewPage from '@/features/overview/overview-page'
import RemindersPage from '@/features/reminders/reminders-page'
import { SmsSection } from '@/features/settings/sms-section'
import { answer, callsTo, type Call, sent } from './fake-supabase'
import { admin, show } from './render'

// What the dashboard does not know, it must not present as a fact: "nothing", "nobody" and "none" are
// answers of the database, not of a request that is still running or has failed.

const lost = { error: { message: 'TypeError: Failed to fetch' } }
const single = ({ steps }: Call) => steps.some(([step]) => step === 'maybeSingle')
const facility = (id: string, name: string, status = 'active') => ({ id, name, status, county: null, location: null, phone: null, opening_hours: null, opening_hours_sw: null, sms_note_en: null, sms_note_sw: null })
const mother = {
  id: 'mother-1', full_name: 'Amani Mfano', phone: '+254700000150', preferred_language: 'en', facility_id: 'b', status: 'active', consent_status: 'opted_in',
} as MotherDetail

describe('things that need attention', () => {
  const summary = (needs_outcome: number) => ({ data: {
    mothers: { total: 1, active: 1, opted_in: 1 }, appointments: { upcoming: 0, next_7_days: 0, today: 0, needs_outcome }, messages: { received: 0, sent: 0, pending: 0, failed: 0 },
  } })
  const panel = async () => within((await screen.findByRole('heading', { name: 'Needs attention' })).closest('section')!)

  it('are only denied when everything was checked', async () => {
    answer('dashboard_summary', summary(0))
    show(<OverviewPage />)
    expect(await (await panel()).findByText('Nothing right now.')).toBeInTheDocument()
  })

  it.each(['mothers', 'message_templates', 'dashboard_summary'])('are not denied when %s could not be read', async (source) => {
    answer('dashboard_summary', summary(0))
    answer(source, lost)
    const { user } = show(<OverviewPage />)
    expect(await (await panel()).findByText(/Not everything could be checked/)).toBeInTheDocument()
    expect(screen.queryByText('Nothing right now.')).not.toBeInTheDocument()
    answer(source, source === 'dashboard_summary' ? summary(0) : {})
    await user.click((await panel()).getByRole('button', { name: 'Try again' }))
    expect(await (await panel()).findByText('Nothing right now.')).toBeInTheDocument()
  })

  it('stay visible when another check fails', async () => {
    answer('dashboard_summary', summary(2))
    answer('mothers', lost)
    show(<OverviewPage />)
    expect(await (await panel()).findByText(/Not everything could be checked/)).toBeInTheDocument()
    expect((await panel()).getByRole('link', { name: '2 past appointments without an outcome' })).toBeInTheDocument()
  })
})

describe('the facility of a record', () => {
  const field = () => screen.getByLabelText('Facility')

  it('is shown correctly, although the list of facilities arrives later than the form', async () => {
    answer('facilities', async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
      return { data: [facility('a', 'Clinic A'), facility('b', 'Clinic B')] }
    })
    const { user } = show(<EditMotherDialog mother={mother} onClose={() => undefined} />, { profile: admin })
    expect(field()).toBeDisabled()
    await waitFor(() => expect(field()).toBeEnabled())
    expect(field()).toHaveDisplayValue('Clinic B')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent(callsTo('mothers')[0], 'update')).toMatchObject({ facility_id: 'b' }))
  })

  it('stays the same when that facility has been closed since, but others cannot choose it', async () => {
    answer('facilities', { data: [facility('a', 'Clinic A'), facility('b', 'Clinic B', 'inactive')] })
    show(<EditMotherDialog mother={mother} onClose={() => undefined} />, { profile: admin })
    await waitFor(() => expect(field()).toBeEnabled())
    expect(field()).toHaveDisplayValue('Clinic B (inactive)')
    expect(screen.getByRole('option', { name: 'Clinic B (inactive)' })).toBeDisabled()
  })

  it('is replaced by an explanation when the list cannot be loaded', async () => {
    answer('facilities', lost)
    show(<EditMotherDialog mother={mother} onClose={() => undefined} />, { profile: admin })
    expect(await screen.findByRole('alert')).toHaveTextContent('No connection to the server.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('other pages', () => {
  it('a facility without a list of its staff does not claim that nobody works there', async () => {
    answer('facilities', { data: [facility('b', 'Clinic B')] })
    answer('profiles', lost)
    const { user } = show(<FacilitiesPage />, { profile: admin })
    await user.click(await screen.findByRole('button', { name: 'Clinic B' }))
    expect(await screen.findByText(/No connection to the server/)).toBeInTheDocument()
    expect(screen.queryByText(/Nobody is assigned/)).not.toBeInTheDocument()
  })

  it('a conversation that cannot be loaded does not keep loading for ever', async () => {
    const message = { id: 'message-1', direction: 'inbound', status: 'received', provider: 'simulator', kind: 'command', phone: mother.phone, body: 'MENU', created_at: '2027-01-04T07:00:00Z', language: 'en' }
    answer('message_logs', (call) => single(call) ? { data: message } : lost)
    show(<MessageDetails id="message-1" onClose={() => undefined} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No connection to the server.')
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
  })

  it('a facility that could not be loaded is not called incomplete', async () => {
    answer('message_templates', { data: [{ id: 't', key: 'rest', language: 'en', category: 'pregnancy_education', title: 'Rest', body: 'Rest. {facility}', is_published: true, review_status: 'approved' }] })
    answer('facilities', lost)
    show(<SendMessageDialog mother={mother} onClose={() => undefined} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No connection to the server.')
    expect(screen.queryByLabelText('Message')).not.toBeInTheDocument()
  })

  it('the history of the reminders does not vanish without a word', async () => {
    answer('reminder_runs', lost)
    show(<RemindersPage />)
    expect(await screen.findByText('The recent runs could not be loaded.')).toBeInTheDocument()
  })

  it('the scheduler has "no run yet" only if the database says so', async () => {
    const status = { outboundProvider: 'simulator', africasTalking: { configured: false, environment: null, senderIdSet: false, webhookTokenSet: true }, cronSecretSet: true }
    answer('system-status', { data: status })
    answer('scheduler_status', lost)
    const { unmount } = show(<SmsSection />, { profile: admin })
    expect(await screen.findAllByText('Not known')).toHaveLength(3)
    expect(screen.queryByText('No run yet')).not.toBeInTheDocument()
    expect(screen.queryByText('Connected')).not.toBeInTheDocument()
    unmount()

    answer('scheduler_status', { data: { scheduled: true, active: true, secrets_ready: true, last_run_at: null } })
    show(<SmsSection />, { profile: admin })
    expect(await screen.findByText('Running every five minutes')).toBeInTheDocument()
    expect(screen.getByText('No run yet')).toBeInTheDocument()
  })
})
