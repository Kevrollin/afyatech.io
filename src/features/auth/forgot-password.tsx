import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from '@/lib/zod'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/feedback'
import { TextField } from '@/components/ui/field'
import { errorMessage } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { AuthLayout } from './auth-layout'

export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string>()
  const [problem, setProblem] = useState<string>()
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(z.object({ email: z.email('Enter your email address.') })),
  })

  const send = handleSubmit(async ({ email }) => {
    setProblem(undefined)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
    if (error?.status === 429) setProblem('Too many emails were requested. Please wait a while, or ask your administrator for a temporary password.')
    else if (error) setProblem(errorMessage(error))
    else setSentTo(email.trim())
  })

  return (
    <AuthLayout title="Reset your password" intro="We send a link to your email address. You then choose a new password.">
      {sentTo ? (
        <Notice tone="good" title="Check your email">
          If {sentTo} belongs to an account, a link is on its way. It works for one hour. No email? Ask your administrator for a temporary password.
        </Notice>
      ) : (
        <form onSubmit={send} noValidate className="space-y-4">
          {problem && <Notice tone="bad">{problem}</Notice>}
          <TextField label="Email address" type="email" autoComplete="username" autoFocus error={errors.email?.message} {...register('email')} />
          <Button type="submit" variant="primary" busy={isSubmitting} className="w-full">Send the link</Button>
        </form>
      )}
      <p className="mt-5"><Link to="/sign-in" className="link">Back to sign in</Link></p>
    </AuthLayout>
  )
}
