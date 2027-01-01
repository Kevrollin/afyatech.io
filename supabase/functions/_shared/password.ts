// Without characters that are easily confused when read out or copied by hand (0/O, 1/l/I).
const SETS = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789']

function pick(characters: string): string {
  // Values at the top end are drawn again, so that every character is equally likely.
  const limit = 256 - (256 % characters.length)
  for (;;) {
    const byte = crypto.getRandomValues(new Uint8Array(1))[0]!
    if (byte < limit) return characters[byte % characters.length]!
  }
}

/** Random, for example "Kf7mR-w3TqN-x8bHd". Always meets the password rules of the project. */
export function temporaryPassword(): string {
  for (;;) {
    const password = Array.from({ length: 3 }, () => Array.from({ length: 5 }, () => pick(SETS.join(''))).join('')).join('-')
    if (SETS.every((set) => [...set].some((character) => password.includes(character)))) return password
  }
}
