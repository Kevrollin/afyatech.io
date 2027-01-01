import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const alias = {
  '@': resolve(import.meta.dirname, 'src'),
  '@shared': resolve(import.meta.dirname, 'supabase/functions/_shared'),
}

export default defineConfig({
  test: {
    // The groups run one after another (groupOrder), so that a small laptop can cope with them.
    projects: [
      // SMS engine, providers, reminder rules and helpers. No network, no database.
      { resolve: { alias }, test: { name: 'unit', include: ['tests/unit/**/*.test.ts'], environment: 'node', sequence: { groupOrder: 1 } } },
      // The real migrations in an in-process Postgres.
      {
        resolve: { alias },
        test: {
          name: 'db', include: ['tests/db/**/*.test.ts'], environment: 'node',
          testTimeout: 20_000, hookTimeout: 60_000, maxWorkers: 2, sequence: { groupOrder: 2 },
        },
      },
      // React components.
      {
        plugins: [react()], resolve: { alias },
        test: {
          name: 'ui', include: ['tests/ui/**/*.test.{ts,tsx}'], environment: 'jsdom', setupFiles: ['tests/ui/setup.ts'],
          maxWorkers: 3, sequence: { groupOrder: 3 },
        },
      },
      // The deployed Supabase project. Needs .env. Not part of "npm test".
      {
        resolve: { alias },
        test: {
          name: 'live', include: ['tests/live/**/*.test.ts'], environment: 'node',
          globalSetup: ['tests/live/global-setup.ts'], testTimeout: 60_000, hookTimeout: 60_000, maxWorkers: 3, sequence: { groupOrder: 4 },
        },
      },
    ],
  },
})
