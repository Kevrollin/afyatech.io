import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types.ts'

export type Db = SupabaseClient<Database>

export class DatabaseError extends Error {
  override name = 'DatabaseError'
}

/** Gives the data, or throws. No failed database call may pass unnoticed. */
export function unwrap<T>(result: { data: T; error: { message: string; code?: string } | null }): NonNullable<T> {
  if (result.error) throw new DatabaseError(`${result.error.code ?? ''} ${result.error.message}`.trim())
  if (result.data === null || result.data === undefined) throw new DatabaseError('No data returned.')
  return result.data
}

/** The same for calls where "nothing found" is a normal answer. */
export function unwrapMaybe<T>(result: { data: T; error: { message: string; code?: string } | null }): T {
  if (result.error) throw new DatabaseError(`${result.error.code ?? ''} ${result.error.message}`.trim())
  return result.data
}

export function check(result: { error: { message: string; code?: string } | null }): void {
  if (result.error) throw new DatabaseError(`${result.error.code ?? ''} ${result.error.message}`.trim())
}
