import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { LoadingPage, Notice } from '@/components/ui/feedback'
import { TextField } from '@/components/ui/field'
import { useToast } from '@/components/ui/use-toast'
import { errorMessage } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { AuthLayout } from './auth-layout'
import { newPasswordPair, PASSWORD_HINT } from './password-rules'
import { useSession } from './session'

function NewPasswordForm({ onDone }: { onDone: () => void }) {
  const toast = useToast()
  const [problem, setProblem] = useState<string>()
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(newPasswordPair), defaultValues: { password: '', repeat: '' },
  })
  const save = handleSubmit(async ({ password }) => {
    setProblem(undefined)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      setProblem(error.code === 'same_password' ? 'Choose a password that is different from the current one.' : error.code === 'weak_password' ? PASSWORD_HINT : errorMessage(error))
      return
    }
    toast.success('Your new password is saved.')
    onDone()
  })
  return (
    <form onSubmit={save} noValidate className="space-y-4">
      {problem && <Notice tone="bad">{problem}</Notice>}
      <TextField label="New password" type="password" autoComplete="new-password" autoFocus hint={PASSWORD_HINT} error={errors.password?.message} {...register('password')} />
      <TextField label="Repeat the new password" type="password" autoComplete="new-password" error={errors.repeat?.message} {...register('repeat')} />
      <Button type="submit" variant="primary" busy={isSubmitting} className="w-full">Save password</Button>
    </form>
  )
}

/** Reached through the link in the recovery email. */
export function ResetPasswordPage() {
  const { state, recovering, finishRecovery, refresh } = useSession()
  if (state.status === 'loading') return <LoadingPage />
  if (!recovering && state.status !== 'ready') {
    return (
      <AuthLayout title="This link no longer works">
        <Notice tone="warn">Recovery links work once and for one hour. Please ask for a new one.</Notice>
        <p className="mt-5"><Link to="/forgot-password" className="link">Send a new link</Link></p>
      </AuthLayout>
    )
  }
  return (
    <AuthLayout title="Choose a new password">
      <NewPasswordForm onDone={() => { refresh(); finishRecovery() }} />
      {!recovering && <p className="mt-5"><Link to="/" className="link">Go to the dashboard</Link></p>}
    </AuthLayout>
  )
}

/** Shown after signing in with a temporary password, before anything else. */
export function FirstPasswordPage() {
  const { refresh, signOut } = useSession()
  return (
    <AuthLayout title="Choose your own password" intro="You signed in with a temporary password. Replace it with one that only you know.">
      <NewPasswordForm onDone={refresh} />
      <p className="mt-5"><button type="button" className="link" onClick={() => void signOut()}>Sign out</button></p>
    </AuthLayout>
  )
}
