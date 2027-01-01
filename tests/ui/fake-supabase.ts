import { vi } from 'vitest'

// A stand-in for the Supabase client. A test prepares the answers, and can look at the calls afterwards.
export interface Call {
  /** The table, database function or Edge Function. */
  name: string
  /** The parts of the query in their order, for example ['eq', 'id', '42']. */
  steps: unknown[][]
}
interface Answer {
  data?: unknown
  error?: unknown
  count?: number
}
type Prepared = Answer | ((call: Call) => Answer | Promise<Answer>)

let answers: Record<string, Prepared> = {}
export let calls: Call[] = []

/** The next answers of a table or function, until the end of the test. */
export const answer = (name: string, prepared: Prepared) => { answers[name] = prepared }
export const callsTo = (name: string) => calls.filter((call) => call.name === name)
/** What was written in a call: the values given to insert, update, rpc or invoke. */
export const sent = (call: Call | undefined, step: string) => call?.steps.find(([name]) => name === step)?.[1]

/** Without a prepared answer, a list is empty and a single record is missing, as in an empty database. */
async function run(call: Call): Promise<Required<Answer>> {
  const prepared = answers[call.name]
  const isList = call.steps.some(([step]) => step === 'select') && !call.steps.some(([step]) => step === 'single' || step === 'maybeSingle')
  return { data: isList ? [] : null, error: null, count: 0, ...(typeof prepared === 'function' ? await prepared(call) : prepared) }
}

/** Every method of the query builder returns the builder. Waiting for it gives the prepared answer. */
function query(name: string, first: unknown[][] = []): unknown {
  const call: Call = { name, steps: first }
  calls.push(call)
  const builder: unknown = new Proxy({}, {
    get: (_, property) => property === 'then'
      ? (resolve: (value: unknown) => void, refuse: (reason: unknown) => void) => { run(call).then(resolve, refuse) }
      : (...values: unknown[]) => { call.steps.push([property, ...values]); return builder },
  })
  return builder
}

type Listener = (event: string, session: { user: { id: string } } | null) => void
let listeners: Listener[] = []
let session: { user: { id: string } } | null = null

/** Signs somebody in or out, and tells the page about it. */
export function setSession(userId: string | null, event = userId ? 'SIGNED_IN' : 'SIGNED_OUT') {
  session = userId ? { user: { id: userId } } : null
  listeners.forEach((listener) => listener(event, session))
}

export interface FakeChannel {
  name: string
  tables: Record<string, () => void>
  status: (state: string) => void
  system: (event: { extension: string; status: string }) => void
}
export let channels: FakeChannel[] = []
export let removed: string[] = []

export const auth = {
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  signOut: vi.fn(() => { setSession(null); return Promise.resolve({ error: null }) }),
  onAuthStateChange: (listener: Listener) => {
    listeners.push(listener)
    queueMicrotask(() => listener('INITIAL_SESSION', session))
    return { data: { subscription: { unsubscribe: () => { listeners = listeners.filter((other) => other !== listener) } } } }
  },
}

export const supabase = {
  auth,
  from: (table: string) => query(table),
  rpc: (name: string, values?: unknown) => query(name, [['rpc', values]]),
  channel: (name: string) => {
    const fake: FakeChannel = { name, tables: {}, status: () => undefined, system: () => undefined }
    channels.push(fake)
    const channel = {
      name,
      on: (type: string, { table }: { table?: string }, notify: () => void) => {
        // The callbacks for tables and for messages of the server look alike here.
        if (table) fake.tables[table] = notify
        else if (type === 'system') fake.system = notify
        return channel
      },
      subscribe: (notify: (state: string) => void) => { fake.status = notify; return channel },
    }
    return channel
  },
  removeChannel: ({ name }: { name: string }) => { removed.push(name); return Promise.resolve('ok') },
}

/** Edge Functions: a prepared error is thrown, like in the real client. */
export async function invoke(name: string, body: Record<string, unknown>) {
  const call: Call = { name, steps: [['invoke', body]] }
  calls.push(call)
  const { data, error } = await run(call)
  if (error) throw error
  return data
}

export function reset() {
  answers = {}
  calls = []
  listeners = []
  session = null
  channels = []
  removed = []
  vi.clearAllMocks()
}
