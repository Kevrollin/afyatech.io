// Browsers offer crypto.randomUUID and the clipboard only on https addresses and on localhost. A phone that
// opens the dashboard of a computer in the same Wi-Fi has neither. Everything else has to work there.

/** Random letters and digits for names that only have to differ from each other. Not for secrets. */
export const randomText = (length: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => (byte % 36).toString(36)).join('')

/** Fails where there is no clipboard, so that the page can ask to select the text instead. */
export async function copyText(text: string): Promise<void> {
  await navigator.clipboard.writeText(text)
}
