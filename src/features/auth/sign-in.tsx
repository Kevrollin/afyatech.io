import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation } from 'react-router'
import { z } from '@/lib/zod'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/feedback'
import { TextField } from '@/components/ui/field'
import { errorMessage } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { AuthLayout } from './auth-layout'
import { useSession } from './session'

const Credentials = z.object({
  email: z.email('Enter your email address.'),
  password: z.string().min(1, 'Enter your password.'),
})

export function SignInPage() {
  const { state } = useSession()
  const location = useLocation()
  const [problem, setProblem] = useState<string>()
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(Credentials) })

  // With an inactive account or a failed connection, the page behind this one explains what is wrong.
  if (state.status !== 'signed-out' && state.status !== 'loading') {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from ?? '/'} replace />
  }

  const signIn = handleSubmit(async ({ email, password }) => {
    setProblem(undefined)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (!error) return
    // The same answer for a wrong password, an unknown address and a suspended account.
    if (error.status === 400 || error.code === 'user_banned') setProblem('The email address or password is not correct.')
    else if (error.status === 429) setProblem('Too many attempts. Please wait a few minutes and try again.')
    else setProblem(errorMessage(error))
  })

  return (
    <AuthLayout title="Sign in" intro="For staff of participating health facilities.">
      <form onSubmit={signIn} noValidate className="space-y-4">
        {problem && <Notice tone="bad">{problem}</Notice>}
        <TextField label="Email address" type="email" autoComplete="username" autoFocus error={errors.email?.message} {...register('email')} />
        <TextField label="Password" type="password" autoComplete="current-password" error={errors.password?.message} {...register('password')} />
        <Button type="submit" variant="primary" busy={isSubmitting || state.status === 'loading'} className="w-full">Sign in</Button>
      </form>
      <p className="mt-5"><Link to="/forgot-password" className="link">Forgot your password?</Link></p>
      <p className="mt-2 text-muted">New here? Your administrator creates your account.</p>
    </AuthLayout>
  )
}
