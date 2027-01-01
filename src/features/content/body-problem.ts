import type { ContentCategory } from '@shared/domain.ts'
import { toSmsText, unsupportedCharacters } from '@shared/sms/encoding.ts'
import { invalidTokens } from '@shared/sms/templates.ts'

const BODY_LIMIT = 459

/** What is wrong with a text, or null. The database checks the length as well. */
export function bodyProblem(body: string, category: ContentCategory): string | null {
  const text = toSmsText(body)
  if (text.length < 10) return 'Write at least 10 characters.'
  if (text.length > BODY_LIMIT) return `At most ${BODY_LIMIT} characters, which is three SMS parts.`
  const unknown = invalidTokens(text, category)
  if (unknown.length) return `Not known: {${unknown[0]}}. Use the placeholders below the text.`
  const unsupported = unsupportedCharacters(text)
  if (unsupported.length) return `An SMS cannot carry these characters: ${unsupported.join(' ')}`
  return null
}
