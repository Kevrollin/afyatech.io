import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { ErrorBoundary } from '@/components/layout/error-boundary'
import { Button } from '@/components/ui/button'
import { DataTable, Pagination } from '@/components/ui/data-table'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { ChoiceField, TextField } from '@/components/ui/field'
import { AppError, errorMessage } from '@/lib/errors'
import { withRule } from '@/lib/form'
import { loadPage } from '@/lib/load-page'
import { worthAnotherTry } from '@/lib/query-client'

describe('fields', () => {
  it('connect their hint or problem with the input', () => {
    const { rerender } = render(<TextField label="Phone" hint="With the area code." />)
    expect(screen.getByLabelText('Phone')).toHaveAccessibleDescription('With the area code.')
    expect(screen.getByLabelText('Phone')).not.toHaveAttribute('aria-invalid')
    rerender(<TextField label="Phone" hint="With the area code." error="Enter a number." />)
    expect(screen.getByLabelText('Phone')).toHaveAccessibleDescription('Enter a number.')
    expect(screen.getByLabelText('Phone')).toBeInvalid()
  })

  it('a choice reports its own value', async () => {
    const chosen = vi.fn()
    render(<ChoiceField legend="Decision" name="decision" choices={[{ value: 'opt_in', label: 'Yes' }, { value: 'decline', label: 'No' }]} onChange={(event) => chosen(event.target.value)} />)
    await userEvent.click(screen.getByLabelText('No'))
    expect(chosen).toHaveBeenCalledWith('decline')
    expect(screen.getByRole('group', { name: 'Decision' })).toBeInTheDocument()
  })
})

describe('a rule about several fields', () => {
  const Form = withRule(z.object({ name: z.string().min(1, 'Name?'), from: z.string(), to: z.string() }), 'to', ({ from, to }) => to < from ? 'Too early.' : null)
  it('is checked together with the other fields', () => {
    const problems = Form.safeParse({ name: '', from: '2', to: '1' }).error?.issues.map(({ path, message }) => [path[0], message])
    expect(problems).toEqual([['name', 'Name?'], ['to', 'Too early.']])
    expect(Form.safeParse({ name: 'A', from: '1', to: '2' }).success).toBe(true)
  })
})

describe('dialogs', () => {
  it('close with Escape and with the button, but not by a click next to a form', async () => {
    const close = vi.fn()
    const { rerender } = render(<Dialog title="Edit" onClose={close}><input aria-label="Name" /></Dialog>)
    const dialog = screen.getByRole('dialog', { name: 'Edit' })
    fireEvent.pointerDown(dialog)
    expect(close).not.toHaveBeenCalled()
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(close).toHaveBeenCalledTimes(2)
    rerender(<Dialog title="Edit" onClose={close} readOnly>Details</Dialog>)
    fireEvent.pointerDown(dialog)
    expect(close).toHaveBeenCalledTimes(3)
  })

  it('a confirmation shows why it failed, and cannot be pressed twice', async () => {
    const confirm = vi.fn()
    const { rerender } = render(<ConfirmDialog title="Stop?" confirm="Stop" onConfirm={confirm} onClose={() => undefined}>Really?</ConfirmDialog>)
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(confirm).toHaveBeenCalledOnce()
    rerender(<ConfirmDialog title="Stop?" confirm="Stop" busy onConfirm={confirm} onClose={() => undefined}>Really?</ConfirmDialog>)
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(confirm).toHaveBeenCalledOnce()
    rerender(<ConfirmDialog title="Stop?" confirm="Stop" error={new AppError('She has already stopped.')} onConfirm={confirm} onClose={() => undefined}>Really?</ConfirmDialog>)
    expect(screen.getByRole('alert')).toHaveTextContent('She has already stopped.')
  })
})

describe('tables', () => {
  const rows = [{ id: '1', name: 'Asha' }, { id: '2', name: 'Baraka' }]
  function Table() {
    const [sort, setSort] = useState('-registered')
    return <DataTable caption="Mothers" rows={rows} rowKey={(row) => row.id} columns={[{ header: 'Name', sort: 'name', cell: (row) => row.name }]} compact={(row) => <b>{row.name}</b>} sort={sort} onSort={setSort} />
  }

  it('sort by a column, first up and then down, and say so', async () => {
    render(<Table />)
    const header = screen.getByRole('columnheader', { name: 'Name' })
    expect(header).toHaveAttribute('aria-sort', 'none')
    await userEvent.click(within(header).getByRole('button'))
    expect(header).toHaveAttribute('aria-sort', 'ascending')
    await userEvent.click(within(header).getByRole('button'))
    expect(header).toHaveAttribute('aria-sort', 'descending')
  })

  it('become a list on a phone', () => {
    const matchMedia = vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: query === '(max-width: 767px)', addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList)
    render(<Table />)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Mothers' })).getAllByRole('listitem')).toHaveLength(2)
    matchMedia.mockRestore()
  })

  it('are divided into pages', async () => {
    const turn = vi.fn()
    const { rerender } = render(<Pagination page={1} pageSize={25} total={51} onPage={turn} />)
    expect(screen.getByText('1 to 25 of 51')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(turn).toHaveBeenCalledWith(2)
    rerender(<Pagination page={3} pageSize={25} total={51} onPage={turn} />)
    expect(screen.getByText('51 to 51 of 51')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  })
})

describe('errors', () => {
  it('an unexpected one leaves a message instead of an empty page, without details', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const Broken = () => { throw new Error('secret detail of the program') }
    render(<ErrorBoundary><Broken /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toHaveTextContent('This page stopped working')
    expect(document.body).not.toHaveTextContent('secret detail')
    log.mockRestore()
  })

  it('a page that could not be downloaded says so, and makes room for the next one', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const Missing = () => { throw new AppError('Check your internet connection.') }
    const { rerender } = render(<ErrorBoundary path="/mothers"><Missing /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toHaveTextContent('This page could not be loaded')
    expect(screen.getByRole('alert')).toHaveTextContent('Check your internet connection.')
    rerender(<ErrorBoundary path="/appointments"><p>The next page</p></ErrorBoundary>)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('The next page')).toBeInTheDocument()
    log.mockRestore()
  })

  it('a short interruption while downloading is bridged', async () => {
    const lost = new TypeError('Failed to fetch dynamically imported module')
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(lost).mockRejectedValueOnce(lost).mockResolvedValue('the page')
    await expect(loadPage(load, [0, 0])).resolves.toBe('the page')
    expect(load).toHaveBeenCalledTimes(3)
  })

  it.each([
    ['an interruption', { message: 'TypeError: Failed to fetch', code: '' }, true],
    ['a refusal', { message: 'permission denied', code: '42501' }, false],
    ['an expired session', { message: 'JWT expired', code: 'PGRST303' }, false],
    ['a server that did not answer in time', { message: 'AbortError: signal is aborted without reason', code: '' }, false],
    ['a function that did not answer in time', new AppError('No answer', 'TIMEOUT'), false],
  ])('after %s, loading is only tried again if that can help', (_, error, again) => {
    expect(worthAnotherTry(0, error)).toBe(again)
    expect(worthAnotherTry(2, error)).toBe(false)
  })

  it('a longer one ends with advice, and keeps the cause for the console', async () => {
    const lost = new TypeError('Failed to fetch dynamically imported module')
    const load = vi.fn<() => Promise<string>>().mockRejectedValue(lost)
    await expect(loadPage(load, [0, 0])).rejects.toMatchObject({ message: expect.stringContaining('Check your internet connection'), cause: lost })
    expect(load).toHaveBeenCalledTimes(3)
  })

  it.each([
    [{ code: 'P0001', hint: 'CONSENT_OPTED_OUT', message: 'She opted out.' }, 'She opted out.'],
    [{ code: '42501', message: 'new row violates row-level security policy for table "mothers"' }, 'You do not have permission to do this.'],
    [{ code: 'PGRST301', message: 'JWT expired' }, 'Your session has ended. Please sign in again.'],
    [{ message: 'TypeError: Failed to fetch' }, 'No connection to the server. Check your internet connection and try again.'],
    [{ message: 'AbortError: signal is aborted without reason' }, 'The server did not answer in time. If you were sending or saving something, check whether it arrived before you try again.'],
    [{ message: 'relation "private.x" does not exist' }, 'Something went wrong. Please try again.'],
  ])('%j is explained in plain words', (error, text) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(errorMessage(error)).toBe(text)
    log.mockRestore()
  })
})

describe('buttons', () => {
  it('do nothing while they are busy, and do not send a form by accident', async () => {
    const press = vi.fn()
    const submitted = vi.fn((event: React.FormEvent) => event.preventDefault())
    render(<form onSubmit={submitted}><Button busy onClick={press}>Save</Button><Button onClick={press}>Cancel</Button></form>)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(press).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(press).toHaveBeenCalledOnce()
    expect(submitted).not.toHaveBeenCalled()
  })
})
