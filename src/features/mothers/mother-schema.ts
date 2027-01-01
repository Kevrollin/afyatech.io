import { addDays, dueDateFromLmp } from '@shared/dates.ts'
import { normaliseKenyanMobile } from '@shared/phone.ts'
import { z } from '@/lib/zod'
import { toDateInput } from '@/lib/format'

export const fullName = z.string().trim().min(2, 'Enter her full name.').max(120, 'This name is too long.')

/** Accepts the usual ways to write a Kenyan mobile number and gives +2547XXXXXXXX. */
export const kenyanMobile = z.string().trim().min(1, 'Enter her phone number.').transform((value, context) => {
  const phone = normaliseKenyanMobile(value)
  if (!phone) context.addIssue({ code: 'custom', message: 'Enter a Kenyan mobile number, for example 0712 345 678.' })
  return phone ?? ''
})

export type PregnancyBasis = 'lmp' | 'ultrasound' | 'facility_record'

/** Checks that a date is possible for a current pregnancy. Gives the problem, or null. */
export function pregnancyDateProblem(basis: PregnancyBasis, date: string, today = toDateInput()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'Choose a date.'
  if (basis === 'lmp') {
    if (date > today) return 'This date is in the future.'
    if (dueDateFromLmp(date) < addDays(today, -28)) return 'This is more than 44 weeks ago. Please check the date.'
    return null
  }
  if (date < addDays(today, -28)) return 'This due date has passed. Please check the date.'
  if (date > addDays(today, 280)) return 'This due date is more than 40 weeks away. Please check the date.'
  return null
}

/** Read out to the mother before she decides. */
export const CONSENT_STATEMENT = {
  en: 'AfyaTech will send you appointment reminders and general health information by SMS. It does not give a diagnosis or emergency help. You can stop at any time by replying STOP.',
  sw: 'AfyaTech itakutumia vikumbusho vya miadi na taarifa za jumla za afya kwa SMS. Haitambui ugonjwa wala haitoi msaada wa dharura. Unaweza kusitisha wakati wowote kwa kujibu ACHA.',
}
