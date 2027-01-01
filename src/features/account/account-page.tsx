import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from '@/lib/zod'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/feedback'
import { TextField } from '@/components/ui/field'
import { Details, Panel } from '@/components/ui/panel'
import { useToast } from '@/components/ui/use-toast'
import { changedPassword, PASSWORD_HINT } from '@/features/auth/password-rules'
import { useProfile, useSession } from '@/features/auth/session'
import { errorMessage } from '@/lib/errors'
import * as labels from '@/lib/labels'
import { supabase } from '@/lib/supabase'

const NameForm = z.object({ fullName: z.string().trim().min(2, 'Enter your name.').max(120, 'This name is too long.') })

export default function AccountPage() {
  const profile = useProfile()
  return (
    <>
      <PageHeader title="Your account" />
      <div className="max-w-2xl space-y-5">
        <Panel title="Profile">
          <Details columns="two" items={[['Email', profile.email], ['Role', labels.role[profile.role]], ...(profile.facilityName ? [['Facility', profile.facilityName] as [string, string]] : [])]} />
          <NameSection />
        </Panel>
        <Panel title="Change password"><PasswordSection email={profile.email} /></Panel>
      </div>
    </>
  )
}

function NameSection() {
  const profile = useProfile()
  const { refresh } = useSession()
  const toast = useToast()
  const { register, handleSubmit, formState: { errors, isSubmitting, isDirty } } = useForm({ resolver: zodResolver(NameForm), values: { fullName: profile.fullName } })
  const save = handleSubmit(async ({ fullName }) => {
    const { error } = await supabase.from('profiles').update({ full_name: fullName }).eq('id', profile.id).select('id').single()
    if (error) return toast.error(error)
    toast.success('Your name is saved.')
    refresh()
  })
  return (
    <form onSubmit={save} noValidate className="mt-5 flex flex-wrap items-end gap-3 border-t border-line pt-4">
      <TextField className="min-w-0 flex-1 basis-64" label="Name" autoComplete="name" error={errors.fullName?.message} {...register('fullName')} />
      <Button type="submit" disabled={!isDirty} busy={isSubmitting}>Save name</Button>
    </form>
  )
}

function PasswordSection({ email }: { email: string }) {
  const toast = useToast()
  const [problem, setProblem] = useState<string>()
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(changedPassword), defaultValues: { current: '', password: '', repeat: '' },
  })
  const save = handleSubmit(async ({ current, password }) => {
    setProblem(undefined)
    // Asked for again, so that nobody can take over an account on an unattended computer.
    const check = await supabase.auth.signInWithPassword({ email, password: current })
    if (check.error) {
      if (check.error.code === 'invalid_credentials') setError('current', { message: 'This is not your current password.' })
      else setProblem(errorMessage(check.error))
      return
    }
    const { error } = await supabase.auth.updateUser({ password })
    if (error) return setProblem(error.code === 'same_password' ? 'Choose a password that is different from the current one.' : error.code === 'weak_password' ? PASSWORD_HINT : errorMessage(error))
    reset()
    toast.success('Your password is changed.')
  })
  return (
    <form onSubmit={save} noValidate className="max-w-md space-y-4">
      {/* Lets password managers know which account this is. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <TextField label="Current password" type="password" autoComplete="current-password" error={errors.current?.message} {...register('current')} />
      <TextField label="New password" type="password" autoComplete="new-password" hint={PASSWORD_HINT} error={errors.password?.message} {...register('password')} />
      <TextField label="Repeat the new password" type="password" autoComplete="new-password" error={errors.repeat?.message} {...register('repeat')} />
      {problem && <Notice tone="bad">{problem}</Notice>}
      <Button type="submit" variant="primary" busy={isSubmitting}>Change password</Button>
    </form>
  )
}
