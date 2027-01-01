/** A search text without the characters that have a meaning in a filter expression. */
export const cleanSearch = (text: string) => text.replace(/[,()%*\\"':]/g, ' ').replace(/\s+/g, ' ').trim()

/** "0712 345" is stored as "+254712345...", so a number typed the local way is searched that way. */
export function phonePattern(text: string): string | null {
  const digits = text.replace(/[\s+()-]/g, '')
  if (!/^\d{3,12}$/.test(digits)) return null
  return digits.startsWith('0') ? `254${digits.slice(1)}` : digits
}
