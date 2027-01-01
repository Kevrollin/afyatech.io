import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from '@/lib/zod'
import { Button } from '@/components/ui/button'
import { type Column, DataTable } from '@/components/ui/data-table'
import { Actions, ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { ErrorState, LoadingRows, Notice } from '@/components/ui/feedback'
import { SelectField, TextField } from '@/components/ui/field'
import { Panel } from '@/components/ui/panel'
import { Status } from '@/components/ui/status'
import { useToast } from '@/components/ui/use-toast'
import { useProfile } from '@/features/auth/session'
import { FacilityField } from '@/features/facilities/facility-field'
import { copyText } from '@/lib/browser'
import { errorMessage } from '@/lib/errors'
import { withRule } from '@/lib/form'
import * as labels from '@/lib/labels'
import { refreshed } from '@/lib/refresh'
import { invoke, supabase } from '@/lib/supabase'
import { type StaffRow, useStaff } from './api'

const Form = withRule(z.object({
  fullName: z.string().trim().min(2, 'Enter a name.').max(120, 'This name is too long.'),
  email: z.email('Enter an email address.').max(254),
  role: z.enum(['admin', 'health_worker', 'content_reviewer']),
  facilityId: z.string(),
}), 'facilityId', (values) => values.role === 'health_worker' && !values.facilityId ? 'Choose a facility for the health worker.' : null)

type Account = { userId: string; temporaryPassword: string }
type Open = { kind: 'add' } | { kind: 'edit' | 'suspend' | 'reset'; person: StaffRow } | { kind: 'password'; name: string; email: string; password: string }

function useStaffMutation<T, R>(run: (input: T) => Promise<R>) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: run, onSuccess: () => refreshed(queryClient, 'staff') })
}

const accountStatus = (person: StaffRow) => person.status === 'suspended'
  ? <Status label="Suspended" tone="bad" />
  : person.must_change_password ? <Status label="Has not signed in yet" tone="warn" /> : <Status label="Active" tone="good" />

export function UsersSection() {
  const me = useProfile()
  const toast = useToast()
  const { data, error, isLoadingError, refetch } = useStaff()
  const [open, setOpen] = useState<Open | null>(null)
  const setStatus = useStaffMutation((input: { userId: string; status: 'active' | 'suspended' }) => invoke('manage-users', { action: 'set-status', ...input }))
  const reset = useStaffMutation((userId: string) => invoke<Account>('manage-users', { action: 'reset-password', userId }))
  const close = () => { setOpen(null); setStatus.reset(); reset.reset() }

  const actions = (person: StaffRow) => person.id === me.id ? <span className="block text-muted">Your account</span> : (
    <div className="-my-1.5 -ml-3 flex flex-wrap gap-1">
      <Button size="sm" variant="quiet" onClick={() => setOpen({ kind: 'edit', person })}>Edit</Button>
      {person.status === 'active' ? (
        <>
          <Button size="sm" variant="quiet" onClick={() => setOpen({ kind: 'reset', person })}>New password</Button>
          <Button size="sm" variant="quiet" onClick={() => setOpen({ kind: 'suspend', person })}>Suspend</Button>
        </>
      ) : (
        <Button size="sm" variant="quiet" busy={setStatus.isPending} onClick={() => setStatus.mutateAsync({ userId: person.id, status: 'active' }).then(() => toast.success(`${person.full_name} can sign in again.`), toast.error)}>Reactivate</Button>
      )}
    </div>
  )
  const columns: Column<StaffRow>[] = [
    { header: 'Name', cell: (row) => <><span className="block font-medium text-ink">{row.full_name}</span><span className="block text-[0.9375rem] whitespace-nowrap text-muted">{row.email}</span></> },
    // On tablets the facility stands under the role, which leaves the actions their own line.
    { header: 'Role', cell: (row) => <>{labels.role[row.role]}{row.facility && <span className="block text-[0.9375rem] text-muted lg:hidden">{row.facility.name}</span>}</> },
    { header: 'Facility', from: 'lg', cell: (row) => row.facility?.name ?? <span className="text-muted">{row.role === 'admin' ? 'All' : 'None'}</span> },
    { header: 'Account', cell: accountStatus },
    { header: 'Actions', cell: actions },
  ]

  return (
    <>
      <Panel
        title="Staff accounts" description="Nobody can sign up without an administrator." padded={false}
        action={<Button variant="primary" size="sm" icon={UserPlus} onClick={() => setOpen({ kind: 'add' })}>Add account</Button>}
      >
        {isLoadingError ? <div className="p-5"><ErrorState error={error} onRetry={() => void refetch()} /></div> : !data ? <LoadingRows /> : (
          <DataTable
            caption="Staff accounts" rows={data} rowKey={(row) => row.id} columns={columns}
            compact={(row) => (
              <div className="space-y-1">
                <p className="font-semibold text-ink">{row.full_name}</p>
                <p className="text-[0.9375rem] break-all text-muted">{row.email}</p>
                <p>{labels.role[row.role]}{row.facility && `, ${row.facility.name}`}</p>
                {accountStatus(row)}
                {actions(row)}
              </div>
            )}
          />
        )}
      </Panel>
      {(open?.kind === 'add' || open?.kind === 'edit') && (
        <AccountDialog
          person={open.kind === 'edit' ? open.person : undefined} onClose={close}
          onCreated={(name, email, password) => setOpen({ kind: 'password', name, email, password })}
        />
      )}
      {open?.kind === 'suspend' && (
        <ConfirmDialog
          title={`Suspend ${open.person.full_name}?`} confirm="Suspend account" danger busy={setStatus.isPending} error={setStatus.error} onClose={close}
          onConfirm={() => void setStatus.mutateAsync({ userId: open.person.id, status: 'suspended' }).then(() => { toast.success('The account is suspended.'); close() }, () => undefined)}
        >
          <p>This person loses access to all records at once. Everything they recorded stays, and you can reactivate the account later.</p>
        </ConfirmDialog>
      )}
      {open?.kind === 'reset' && (
        <ConfirmDialog
          title={`New password for ${open.person.full_name}?`} confirm="Create new password" busy={reset.isPending} error={reset.error} onClose={close}
          onConfirm={() => void reset.mutateAsync(open.person.id).then(({ temporaryPassword }) => setOpen({ kind: 'password', name: open.person.full_name, email: open.person.email, password: temporaryPassword }), () => undefined)}
        >
          <p>The current password stops working. You receive a temporary one to pass on, which has to be changed at the next sign-in.</p>
        </ConfirmDialog>
      )}
      {open?.kind === 'password' && <PasswordDialog {...open} onClose={close} />}
    </>
  )
}

function AccountDialog({ person, onClose, onCreated }: { person?: StaffRow; onClose: () => void; onCreated: (name: string, email: string, password: string) => void }) {
  const toast = useToast()
  const save = useStaffMutation(async (values: z.output<typeof Form>) => {
    const facilityId = values.role === 'content_reviewer' ? null : values.facilityId || null
    if (!person) return invoke<Account>('manage-users', { action: 'create', email: values.email, fullName: values.fullName, role: values.role, facilityId })
    const { error } = await supabase.from('profiles').update({ full_name: values.fullName, role: values.role, facility_id: facilityId }).eq('id', person.id).select('id').single()
    if (error) throw error
    return null
  })
  const { register, handleSubmit, control, formState: { errors } } = useForm({
    resolver: zodResolver(Form),
    defaultValues: { fullName: person?.full_name ?? '', email: person?.email ?? '', role: person?.role ?? 'health_worker', facilityId: person?.facility_id ?? '' },
  })
  const role = useWatch({ control, name: 'role' })
  const submit = handleSubmit((values) => save.mutateAsync(values).then((account) => {
    if (account) return onCreated(values.fullName, values.email, account.temporaryPassword)
    toast.success('The account is saved.')
    onClose()
  }, () => undefined))

  return (
    <Dialog title={person ? 'Edit account' : 'Add account'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <TextField label="Full name" autoComplete="off" error={errors.fullName?.message} {...register('fullName')} />
        <TextField label="Email" type="email" autoComplete="off" disabled={Boolean(person)} hint={person ? 'The email address cannot be changed.' : 'Used to sign in and to reset the password.'} error={errors.email?.message} {...register('email', { disabled: false })} />
        <SelectField
          label="Role" choices={labels.options(labels.role)} {...register('role')}
          hint={{ health_worker: 'Works with the mothers of one facility.', admin: 'Sees all facilities, manages accounts and settings.', content_reviewer: 'Reviews and approves health content. Sees no records of mothers.' }[role]}
        />
        {role !== 'content_reviewer' && (
          <FacilityField optional={role === 'admin'} placeholder={role === 'admin' ? 'All facilities' : 'Choose a facility'} error={errors.facilityId?.message} {...register('facilityId')} />
        )}
        {save.isError && <Notice tone="bad">{errorMessage(save.error)}</Notice>}
        <Actions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>{person ? 'Save' : 'Create account'}</Button>
        </Actions>
      </form>
    </Dialog>
  )
}

function PasswordDialog({ name, email, password, onClose }: { name: string; email: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState<'yes' | 'no'>()
  return (
    <Dialog title="Temporary password" onClose={onClose}>
      <p>Pass this on to {name} in person or by phone. It is shown only once and has to be changed at the first sign-in.</p>
      <dl className="mt-4 rounded-md border border-line bg-sunken px-4 py-3">
        <dt className="text-[0.9375rem] text-muted">Email</dt><dd className="break-all text-ink">{email}</dd>
        <dt className="mt-2 text-[0.9375rem] text-muted">Temporary password</dt><dd className="font-mono text-lg text-ink select-all">{password}</dd>
      </dl>
      {copied === 'no' && <p className="mt-2 text-warn">Copying did not work. Please select the password and copy it yourself.</p>}
      <Actions>
        <Button icon={copied === 'yes' ? Check : Copy} onClick={() => void copyText(password).then(() => setCopied('yes'), () => setCopied('no'))}>{copied === 'yes' ? 'Copied' : 'Copy password'}</Button>
        <Button variant="primary" onClick={onClose}>Done</Button>
      </Actions>
    </Dialog>
  )
}
