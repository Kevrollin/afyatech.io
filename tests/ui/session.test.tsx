import { act, screen } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { RequireRole, RequireSession } from '@/features/auth/guards'
import { SessionProvider } from '@/features/auth/session-provider'
import { SignInPage } from '@/features/auth/sign-in'
import { answer, auth, calls, setSession } from './fake-supabase'
import { show } from './render'

const row = {
  id: 'nurse-1', full_name: 'Mercy Mfano', email: 'mercy@afyatech.example', role: 'health_worker', status: 'active', facility_id: 'facility-1',
  must_change_password: false, facility: { name: 'Kisima Demo Health Centre' },
}

const open = (path = '/mothers') => show(
  <SessionProvider>
    <Routes>
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/mothers" element={<RequireSession><h1>Records</h1></RequireSession>} />
      <Route path="/settings" element={<RequireSession><RequireRole roles={['admin']}><h1>Settings</h1></RequireRole></RequireSession>} />
    </Routes>
  </SessionProvider>, { profile: null, path },
)

describe('protected pages', () => {
  it('send a visitor to the sign-in page, without asking the database', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText('Records')).not.toBeInTheDocument()
    expect(calls).toEqual([])
  })

  it('open for an active account, and close at sign-out', async () => {
    answer('profiles', { data: row })
    setSession('nurse-1')
    open()
    expect(await screen.findByText('Records')).toBeInTheDocument()
    act(() => setSession(null))
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText('Records')).not.toBeInTheDocument()
  })

  it.each([['a suspended account', { ...row, status: 'suspended' }], ['an account without a profile', null]])('stay closed for %s', async (_, data) => {
    answer('profiles', { data })
    setSession('nurse-1')
    open()
    expect(await screen.findByRole('heading', { name: 'No access' })).toBeInTheDocument()
    expect(screen.queryByText('Records')).not.toBeInTheDocument()
  })

  it('ask for an own password after signing in with a temporary one', async () => {
    answer('profiles', { data: { ...row, must_change_password: true } })
    setSession('nurse-1')
    open()
    expect(await screen.findByRole('heading', { name: 'Choose your own password' })).toBeInTheDocument()
    expect(screen.queryByText('Records')).not.toBeInTheDocument()
  })

  it('say so when the profile cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    answer('profiles', { error: { message: 'TypeError: Failed to fetch' } })
    setSession('nurse-1')
    open()
    expect(await screen.findByRole('alert')).toHaveTextContent('No connection to the server.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('refuse a role that they are not meant for', async () => {
    answer('profiles', { data: row })
    setSession('nurse-1')
    open('/settings')
    expect(await screen.findByText('This page is not part of your role')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Settings' })).not.toBeInTheDocument()
  })

  it('close when the browser was left alone for more than half an hour', async () => {
    localStorage.setItem('afyatech.last-activity', String(Date.now() - 31 * 60_000))
    answer('profiles', { data: row })
    setSession('nurse-1')
    open()
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(auth.signOut).toHaveBeenCalledOnce()
  })
})

describe('signing in', () => {
  const tryToSignIn = async (error: object) => {
    auth.signInWithPassword.mockResolvedValue({ error })
    const { user } = open('/sign-in')
    await user.type(await screen.findByLabelText('Email address'), 'mercy@afyatech.example')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    return screen.findByRole('alert')
  }

  it('gives the same answer for a wrong password, an unknown address and a suspended account', async () => {
    const answers = []
    for (const error of [{ status: 400, code: 'invalid_credentials' }, { status: 400, code: 'user_not_found' }, { status: 403, code: 'user_banned' }]) {
      answers.push((await tryToSignIn(error)).textContent)
      document.body.innerHTML = ''
    }
    expect(new Set(answers)).toEqual(new Set(['The email address or password is not correct.']))
  })

  it('explains the limit on attempts', async () => {
    expect(await tryToSignIn({ status: 429, code: 'over_request_rate_limit' })).toHaveTextContent('Too many attempts.')
  })
})
