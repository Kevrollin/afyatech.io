/** An error whose message was written for the user. */
export class AppError extends Error {
  readonly code: string
  constructor(message: string, code = 'APP') {
    super(message)
    this.code = code
  }
}

export const NO_ANSWER = 'The server did not answer in time. If you were sending or saving something, check whether it arrived before you try again.'

const UNIQUE: Record<string, string> = {
  mothers_active_phone_key: 'This phone number already belongs to an active record. Ask an administrator if she should be moved to your facility.',
  pregnancies_one_active_key: 'This mother already has an active pregnancy on record. Close it first.',
  appointments_no_double_booking: 'This mother already has an appointment at this date and time.',
  facilities_name_key: 'A facility with this name already exists.',
  message_templates_key_language_key: 'A message with this name already exists in this language.',
}

interface DatabaseProblem {
  code?: string
  message?: string
  hint?: string | null
}

/** What to tell the user. Technical details go to the console, never on the screen. */
export function errorMessage(error: unknown): string {
  if (error instanceof AppError) return error.message
  const { code, message = '', hint } = (error ?? {}) as DatabaseProblem
  // Rules in the database carry a hint such as CONSENT_OPTED_OUT and a message meant for people.
  if (hint && /^[A-Z_]+$/.test(hint)) return message
  if (code === '23505') return Object.entries(UNIQUE).find(([name]) => message.includes(name))?.[1] ?? 'This entry already exists.'
  if (code === '42501') return 'You do not have permission to do this.'
  if (code === '23514' || code === '22P02' || code === '22007') return 'Some details are not valid. Please check the form.'
  if (code === 'PGRST301' || code === 'PGRST303') return 'Your session has ended. Please sign in again.'
  if (/abort/i.test(message)) return NO_ANSWER
  if (/failed to fetch|network|load failed|failed to send a request/i.test(message)) {
    return 'No connection to the server. Check your internet connection and try again.'
  }
  console.error(error)
  return 'Something went wrong. Please try again.'
}
