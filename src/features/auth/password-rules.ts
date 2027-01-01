import { z } from '@/lib/zod'
import { withRule } from '@/lib/form'

/** The same rules as in the settings of Supabase Auth. */
export const newPassword = z.string()
  .min(10, 'Use at least 10 characters.')
  .regex(/[a-z]/, 'Add a lower case letter.')
  .regex(/[A-Z]/, 'Add a capital letter.')
  .regex(/[0-9]/, 'Add a digit.')

const different = ({ password, repeat }: { password: string; repeat: string }) => password === repeat ? null : 'The two passwords are different.'
export const newPasswordPair = withRule(z.object({ password: newPassword, repeat: z.string() }), 'repeat', different)
export const changedPassword = withRule(z.object({ current: z.string().min(1, 'Enter your current password.'), password: newPassword, repeat: z.string() }), 'repeat', different)

export const PASSWORD_HINT = 'At least 10 characters, with capital and lower case letters and a digit.'
