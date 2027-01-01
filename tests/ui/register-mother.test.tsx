import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { addDays } from '@shared/dates.ts'
import RegisterMotherPage from '@/features/mothers/register-mother-page'
import { toDateInput } from '@/lib/format'
import { answer, callsTo, sent } from './fake-supabase'
import { admin, show } from './render'

const facilities = [
  { id: 'facility-1', name: 'Kisima Demo Health Centre', status: 'active' },
  { id: 'facility-2', name: 'Closed Clinic', status: 'inactive' },
]
const submit = () => screen.getByRole('button', { name: 'Register mother' })

async function fillIn(user: ReturnType<typeof show>['user'], { decision = 'She agrees to receive messages' } = {}) {
  await user.type(screen.getByLabelText('Full name'), '  Amani Mfano ')
  await user.type(screen.getByLabelText('Mobile phone'), '0712 345-678')
  await user.click(screen.getByLabelText('Kiswahili'))
  await user.type(screen.getByLabelText('First day of the last period'), addDays(toDateInput(), -70))
  await user.click(screen.getByLabelText(new RegExp(decision)))
}

describe('registering a mother', () => {
  it('shows all problems at once, next to their fields, and sends nothing', async () => {
    const { user } = show(<RegisterMotherPage />)
    await user.click(submit())
    for (const message of ['Enter her full name.', 'Enter her phone number.', 'Choose a language.', 'Choose a date.', 'Record what she decided.']) {
      expect(await screen.findByText(message)).toBeInTheDocument()
    }
    const phone = screen.getByLabelText('Mobile phone')
    expect(phone).toHaveAttribute('aria-invalid', 'true')
    expect(phone).toHaveAccessibleDescription('Enter her phone number.')
    expect(callsTo('register_mother')).toEqual([])
  })

  it.each(['12345', '0212 345 678', '+255 712 345 678', '07123456789'])('refuses the number %s', async (number) => {
    const { user } = show(<RegisterMotherPage />)
    await user.type(screen.getByLabelText('Mobile phone'), number)
    await user.click(submit())
    expect(await screen.findByText('Enter a Kenyan mobile number, for example 0712 345 678.')).toBeInTheDocument()
  })

  it('sends the number in one format, the calculated basis and her decision', async () => {
    answer('register_mother', { data: 'mother-1' })
    const { user } = show(<RegisterMotherPage />)
    await fillIn(user)
    expect(screen.getByText(/10 weeks and 0 days today/)).toBeInTheDocument()
    await user.click(submit())
    await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('/mothers/mother-1'))
    expect(sent(callsTo('register_mother')[0], 'rpc')).toMatchObject({
      p_full_name: 'Amani Mfano', p_phone: '+254712345678', p_preferred_language: 'sw', p_facility_id: 'facility-1',
      p_consent_given: true, p_due_date_basis: 'lmp', p_lmp_date: addDays(toDateInput(), -70),
    })
    expect(screen.getByText('Amani Mfano is registered.')).toBeInTheDocument()
  })

  it('never turns "not asked yet" into a decision', async () => {
    answer('register_mother', { data: 'mother-1' })
    const { user } = show(<RegisterMotherPage />)
    await fillIn(user, { decision: 'Not asked yet' })
    await user.click(submit())
    await waitFor(() => expect(callsTo('register_mother')).toHaveLength(1))
    expect(sent(callsTo('register_mother')[0], 'rpc')).toMatchObject({ p_consent_given: null })
  })

  it('explains a number that is already taken, and keeps what was typed', async () => {
    answer('register_mother', { error: { code: '23505', message: 'duplicate key value violates unique constraint "mothers_active_phone_key"' } })
    const { user } = show(<RegisterMotherPage />)
    await fillIn(user)
    await user.click(submit())
    expect(await screen.findByRole('alert')).toHaveTextContent('This phone number already belongs to an active record.')
    expect(screen.getByLabelText('Full name')).toHaveValue('  Amani Mfano ')
  })

  it('reads the consent statement in the language of the mother', async () => {
    const { user } = show(<RegisterMotherPage />)
    expect(screen.getByText(/It does not give a diagnosis or emergency help/)).toBeInTheDocument()
    await user.click(screen.getByLabelText('Kiswahili'))
    expect(screen.getByText(/Haitambui ugonjwa wala haitoi msaada wa dharura/)).toBeInTheDocument()
  })

  it('lets only administrators choose the facility, and only an active one', async () => {
    answer('facilities', { data: facilities })
    const { unmount } = show(<RegisterMotherPage />)
    expect(screen.queryByLabelText('Facility')).not.toBeInTheDocument()
    unmount()
    show(<RegisterMotherPage />, { profile: admin })
    expect(await screen.findByRole('option', { name: 'Kisima Demo Health Centre' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Closed Clinic' })).not.toBeInTheDocument()
  })
})
