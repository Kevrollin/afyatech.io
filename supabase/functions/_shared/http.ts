import { z } from 'zod'
import { type Db, unwrapMaybe } from './db.ts'
import type { AppRole } from './domain.ts'

/** An error with a message that may be shown to the person using the dashboard. */
export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message)
  }
}

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

/** Turns errors into answers. Unexpected ones are logged in full and reported without detail. */
export async function respond(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run()
  } catch (error) {
    if (error instanceof HttpError) return json({ error: { code: error.code, message: error.message } }, error.status)
    console.error(error)
    return json({ error: { code: 'INTERNAL', message: 'Something went wrong on the server. Please try again.' } }, 500)
  }
}

export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  if (request.method !== 'POST') throw new HttpError(405, 'METHOD', 'Use POST.')
  const parsed = schema.safeParse(await request.json().catch(() => undefined))
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new HttpError(400, 'INVALID_INPUT', issue ? `${issue.path.join('.') || 'Request'}: ${issue.message}` : 'Invalid request.')
  }
  return parsed.data
}

export interface Caller {
  id: string
  role: AppRole
}

/** The signed-in staff member. The database applies the caller's own rights to this lookup. */
export async function requireStaff(supabase: Db, userId: string | undefined, roles: AppRole[]): Promise<Caller> {
  const profile = userId
    ? unwrapMaybe(await supabase.from('profiles').select('role, status').eq('id', userId).maybeSingle())
    : null
  if (!profile || profile.status !== 'active') throw new HttpError(403, 'NO_ACCESS', 'Your account has no access to this system.')
  if (!roles.includes(profile.role)) throw new HttpError(403, 'NO_ACCESS', 'Your role does not allow this action.')
  return { id: userId!, role: profile.role }
}

/** Compares two secrets in the same time, whether they differ in the first or the last character. */
export async function sameSecret(given: string | null, expected: string | undefined): Promise<boolean> {
  if (!given || !expected) return false
  const hash = async (value: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))
  const [a, b] = await Promise.all([hash(given), hash(expected)])
  return a.reduce((difference, byte, i) => difference | (byte ^ b[i]!), 0) === 0
}
