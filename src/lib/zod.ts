import { z } from 'zod'

// Zod speeds itself up with generated code. The security policy of the dashboard forbids that, and
// some browsers report the attempt as an error. This tells Zod not to try.
z.config({ jitless: true })

export { z }
