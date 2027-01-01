import { onlineManager, type QueryClient } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppShell } from '@/components/layout/app-shell'
import ContentEditorPage from '@/features/content/content-editor-page'
import MotherPage from '@/features/mothers/mother-page'
import { answer, callsTo, sent } from './fake-supabase'
import { show } from './render'

const lost = { error: { message: 'TypeError: Failed to fetch' } }
const mother = {
  id: 'mother-1', full_name: 'Amani Mfano', phone: '+254700000150', preferred_language: 'en', facility_id: 'facility-1', status: 'active', consent_status: 'opted_in',
  facility: { name: 'Kisima Demo Health Centre' }, pregnancies: [], appointments: [], consent_events: [], created_at: '2027-01-04T07:00:00Z',
}
const pages = (
  <Routes>
    <Route element={<AppShell />}>
      <Route path="/mothers/:id" element={<MotherPage />} />
      <Route path="/content/:key" element={<ContentEditorPage />} />
    </Route>
  </Routes>
)
const OUTDATED = /What you see may be out of date/

beforeEach(() => {
  answer('mothers', { data: mother })
  answer('facilities', { data: [{ id: 'facility-1', name: 'Kisima Demo Health Centre', status: 'active' }] })
})

describe('when a refresh fails', () => {
  async function refreshInVain(queryClient: QueryClient, table: string) {
    answer(table, lost)
    await act(() => queryClient.invalidateQueries())
    expect(await screen.findByText(OUTDATED)).toBeInTheDocument()
    expect(screen.getAllByText('Not up to date').length).toBeGreaterThan(0)
  }

  it('a text that is being written stays', async () => {
    answer('message_templates', { data: [{ id: 't', key: 'rest', language: 'en', category: 'pregnancy_education', title: 'Rest', body: 'Rest.', review_status: 'draft', is_published: false, updated_at: '2027-01-04T07:00:00Z' }] })
    const { user, queryClient } = show(pages, { path: '/content/rest' })
    const [, kiswahili] = await screen.findAllByLabelText('Text') as [HTMLElement, HTMLElement]
    await user.type(kiswahili, 'Pumzika mchana')
    await refreshInVain(queryClient, 'message_templates')
    expect(screen.getAllByLabelText('Text')[1]).toHaveValue('Pumzika mchana')
  })

  it('an open form stays, and the notice disappears once the refresh works', async () => {
    const { user, queryClient } = show(pages, { path: '/mothers/mother-1' })
    await user.click(await screen.findByRole('button', { name: 'Book appointment' }))
    await user.type(await screen.findByLabelText(/Notes for staff/), 'Bring the card')
    expect(screen.queryByText(OUTDATED)).not.toBeInTheDocument()
    await refreshInVain(queryClient, 'mothers')
    expect(screen.getByLabelText(/Notes for staff/)).toHaveValue('Bring the card')
    expect(screen.getByRole('heading', { name: 'Amani Mfano', level: 1 })).toBeInTheDocument()

    answer('mothers', { data: mother })
    await user.click(within(screen.getByText(OUTDATED)).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.queryByText(OUTDATED)).not.toBeInTheDocument())
    expect(screen.getByLabelText(/Notes for staff/)).toHaveValue('Bring the card')
  })
})

describe('without a network', () => {
  beforeEach(() => onlineManager.setOnline(false))
  afterEach(() => onlineManager.setOnline(true))

  it('a page says so instead of loading for ever', async () => {
    answer('mothers', lost)
    show(pages, { path: '/mothers/mother-1' })
    expect(await screen.findByText(/No connection to the server/)).toBeInTheDocument()
  })

  it('saving says so at once, and works again later', async () => {
    const { user } = show(pages, { path: '/mothers/mother-1' })
    await user.click(await screen.findByRole('button', { name: /Edit/ }))
    const form = within(screen.getByRole('dialog', { name: 'Edit details' }))
    await user.clear(form.getByLabelText('Full name'))
    await user.type(form.getByLabelText('Full name'), 'Amani Mfano Baraka')
    answer('mothers', lost)
    await user.click(form.getByRole('button', { name: 'Save' }))
    expect(await form.findByRole('alert')).toHaveTextContent('No connection to the server.')
    expect(form.getByRole('button', { name: 'Save' })).toBeEnabled()

    answer('mothers', { data: mother })
    await user.click(form.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('The details are saved.')).toBeInTheDocument()
    expect(callsTo('mothers').map((call) => sent(call, 'update')).filter(Boolean)).toHaveLength(2)
  })
})
