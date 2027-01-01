import type { z } from './zod'

/**
 * Adds a rule that looks at several fields and shows its message at one of them. A plain refine()
 * waits until every field is right on its own, so people would see this problem only after correcting
 * all the others. Here all problems appear at once.
 */
export function withRule<S extends z.ZodObject>(schema: S, field: keyof z.output<S> & string, problem: (values: z.output<S>) => string | null | undefined) {
  return schema.refine((values) => !problem(values as z.output<S>), {
    path: [field],
    when: () => true,
    error: (issue) => problem(issue.input as z.output<S>) ?? undefined,
  })
}
