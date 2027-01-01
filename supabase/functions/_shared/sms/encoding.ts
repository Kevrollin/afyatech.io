// The GSM 03.38 alphabet. A text that stays inside it fits 160 characters in one SMS part.
// One character outside it reduces that to 70, so messages are kept within this set.
const BASIC =
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà'
const EXTENDED = '^{}\\[~]|€'

const REPLACEMENTS: Record<string, string> = {
  '‘': "'", '’': "'", 'ʼ': "'", '`': "'", '“': '"', '”': '"', '–': '-', '—': '-', '…': '...', '•': '-', '\u00a0': ' ', '\t': ' ',
}

/** Characters that an SMS cannot carry cheaply, for showing to the person who writes a template. */
export function unsupportedCharacters(text: string): string[] {
  return [...new Set([...toSmsText(text)].filter((char) => !BASIC.includes(char) && !EXTENDED.includes(char)))]
}

/** Replaces typographic quotes, dashes and similar characters by their plain versions. */
export function toSmsText(text: string): string {
  return [...text.replace(/\r\n/g, '\n')].map((char) => REPLACEMENTS[char] ?? char).join('').trim()
}

/** How many SMS parts the mobile network will use, and be paid for. */
export function countSegments(text: string): number {
  const characters = [...text]
  if (characters.every((char) => BASIC.includes(char) || EXTENDED.includes(char))) {
    const length = characters.reduce((sum, char) => sum + (EXTENDED.includes(char) ? 2 : 1), 0)
    return length <= 160 ? 1 : Math.ceil(length / 153)
  }
  return text.length <= 70 ? 1 : Math.ceil(text.length / 67)
}
