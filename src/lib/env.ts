function required(name: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_PUBLISHABLE_KEY'): string {
  const value = import.meta.env[name]
  if (typeof value !== 'string' || !value) throw new Error(`${name} is not set. See .env.example.`)
  return value
}

// Everything here ends up in the browser, so none of it may be secret.
export const env = {
  supabaseUrl: required('VITE_SUPABASE_URL'),
  supabaseKey: required('VITE_SUPABASE_PUBLISHABLE_KEY'),
  /** Runs Edge Functions next to the database. Optional. */
  region: (import.meta.env.VITE_SUPABASE_REGION as string | undefined) || undefined,
}
