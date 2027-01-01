import type { Language } from '../domain.ts'

export type Command =
  | 'MENU' | 'HELP' | 'STOP' | 'START' | 'YES'
  | 'APPOINTMENT' | 'EDUCATION' | 'WARNING_SIGNS' | 'FACILITY'
  | 'UNKNOWN'

export interface ParsedCommand {
  command: Command
  /** Set when the word itself is Kiswahili, so this one reply is in Kiswahili whatever the preference. */
  language: Language | null
}

/** Accepted words. English words and numbers are used by everybody, so they say nothing about language. */
const WORDS: Record<string, ParsedCommand> = {
  MENU: { command: 'MENU', language: null },
  ORODHA: { command: 'MENU', language: 'sw' },
  HELP: { command: 'HELP', language: null },
  MSAADA: { command: 'HELP', language: 'sw' },
  '1': { command: 'APPOINTMENT', language: null },
  '2': { command: 'EDUCATION', language: null },
  '3': { command: 'WARNING_SIGNS', language: null },
  '4': { command: 'FACILITY', language: null },
  START: { command: 'START', language: null },
  ANZA: { command: 'START', language: 'sw' },
  YES: { command: 'YES', language: null },
  NDIO: { command: 'YES', language: 'sw' },
  NDIYO: { command: 'YES', language: 'sw' },
}

/** Opting out is honoured generously: any message that begins with one of these words counts. */
const STOP_WORDS: Record<string, ParsedCommand> = {
  STOP: { command: 'STOP', language: null },
  STOPALL: { command: 'STOP', language: null },
  UNSUBSCRIBE: { command: 'STOP', language: null },
  ACHA: { command: 'STOP', language: 'sw' },
}

/**
 * Works out what an incoming SMS asks for. Case, spaces and punctuation do not matter.
 * Apart from STOP, the whole message has to be the command: "2 weeks of pain" must never be read as
 * option 2.
 */
export function parseCommand(text: string): ParsedCommand {
  const words = text.toUpperCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const first = words[0] ?? ''
  if (Object.hasOwn(STOP_WORDS, first)) return STOP_WORDS[first]!
  if (words.length === 1 && Object.hasOwn(WORDS, first)) return WORDS[first]!
  return { command: 'UNKNOWN', language: null }
}
