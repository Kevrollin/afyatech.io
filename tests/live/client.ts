import { createClient } from '@supabase/supabase-js'
import type { Database } from '@shared/database.types.ts'
import { inject } from 'vitest'
import { adminClient, loadEnv } from '../../scripts/lib.ts'

loadEnv()
export const live = inject('live')
export type UserName = keyof typeof live.users

/** The Data API and the functions as one of the test users sees them. */
export const as = (user: UserName) =>
  createClient<Database>(live.url, live.publishableKey, { accessToken: async () => live.users[user].token })
export const anonymous = () =>
  createClient<Database>(live.url, live.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } })
/** Full access, for preparing and checking. */
export const service = adminClient()

export { newPhone } from '../support/fixture.ts'

/** Calls an Edge Function the way the browser does. */
export async function call(name: string, body: unknown, options: { user?: UserName; headers?: Record<string, string>; query?: string } = {}) {
  const response = await fetch(`${live.url}/functions/v1/${name}${options.query ?? ''}`, {
    method: 'POST',
    headers: {
      ...(options.user ? { authorization: `Bearer ${live.users[options.user].token}`, apikey: live.publishableKey } : {}),
      ...(body instanceof URLSearchParams ? {} : { 'content-type': 'application/json' }),
      ...options.headers,
    },
    body: body instanceof URLSearchParams ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  }).catch((error) => {
    throw new Error(`${name} did not answer: ${error}`)
  })
  const text = await response.text()
  let data: Record<string, unknown>
  try {
    data = JSON.parse(text)
  } catch {
    data = { raw: text }
  }
  return { status: response.status, data, error: (data.error as { code?: string } | undefined)?.code }
}

export function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message)
  return result.data as NonNullable<T>
}
