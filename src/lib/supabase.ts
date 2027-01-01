import { createClient, FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import type { Database } from '@shared/database.types.ts'
import { env } from './env'
import { AppError, NO_ANSWER } from './errors'

/** A lost connection must not leave somebody waiting for minutes. Normal answers take less than a second. */
const LIMIT = 20_000

/** Trying again is the task of the query client. If both did it, the waiting times would multiply. */
export const supabase = createClient<Database>(env.supabaseUrl, env.supabaseKey, { db: { timeout: LIMIT, retry: false } })

export type Enums = Database['public']['Enums']
export type Tables = Database['public']['Tables']
export type Row<T extends keyof Tables> = Tables[T]['Row']

/**
 * Calls an Edge Function and turns its error answer into a message for the user. The region goes into
 * the address, because browsers refuse the header that the "region" option would send.
 */
export async function invoke<T>(name: string, body: Record<string, unknown>, timeout = LIMIT): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(env.region ? `${name}?forceFunctionRegion=${env.region}` : name, { body, timeout })
  if (error instanceof FunctionsHttpError) {
    const answer = (await (error.context as Response).json().catch(() => null)) as { error?: { code: string; message: string } } | null
    throw answer?.error ? new AppError(answer.error.message, answer.error.code) : error
  }
  if (error instanceof FunctionsFetchError && (error.context as Error | undefined)?.name === 'AbortError') throw new AppError(NO_ANSWER, 'TIMEOUT')
  if (error) throw error
  return data as T
}
