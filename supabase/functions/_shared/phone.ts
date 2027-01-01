/**
 * Kenyan phone numbers. Everything is stored as +254 followed by nine digits.
 * Mobile numbers start with 7 or 1 after the country code.
 */
export function normaliseKenyanMobile(input: string): string | null {
  const digits = input.replace(/[\s().-]/g, '')
  const match = /^(?:\+?254|00254|0)?([17]\d{8})$/.exec(digits)
  return match ? `+254${match[1]}` : null
}

/** Facilities may also have a landline, for example 020 271 2345. */
export function normaliseKenyanPhone(input: string): string | null {
  const mobile = normaliseKenyanMobile(input)
  if (mobile) return mobile
  const match = /^(?:\+?254|00254|0)([2-6]\d{7,8})$/.exec(input.replace(/[\s().-]/g, ''))
  return match ? `+254${match[1]}` : null
}

/** The sender of an incoming SMS. Numbers from elsewhere are kept as they are, so they can be shown. */
export function normaliseSender(input: string): string {
  return normaliseKenyanMobile(input) ?? input.trim().slice(0, 20)
}

/** +254712345678 becomes 0712 345 678, the way numbers are written locally. */
export function formatPhone(phone: string): string {
  const match = /^\+254(\d{3})(\d{3})(\d{2,3})$/.exec(phone)
  return match ? `0${match[1]} ${match[2]} ${match[3]}` : phone
}

/** For logs and technical metadata: enough to recognise a number, not enough to use it. */
export function maskPhone(phone: string): string {
  return phone.length > 7 ? `${phone.slice(0, 5)}***${phone.slice(-3)}` : '***'
}
