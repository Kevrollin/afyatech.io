import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import vercel from './vercel.json' with { type: 'json' }

/** The security headers of the deployed site, so that a preview on your computer behaves the same. */
const headers = Object.fromEntries(vercel.headers[0]!.headers.filter(({ key }) => key !== 'Strict-Transport-Security').map(({ key, value }) => [key, value]))

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
      // Code that the dashboard and the Edge Functions have in common: phone numbers, dates, SMS rules.
      '@shared': resolve(import.meta.dirname, 'supabase/functions/_shared'),
    },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true, headers },
  build: {
    target: 'es2022',
    sourcemap: false,
    rolldownOptions: {
      output: {
        // Libraries change less often than the dashboard, so browsers can keep them after an update.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler|@tanstack)[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            { name: 'forms', test: /node_modules[\\/](zod|react-hook-form|@hookform)[\\/]/ },
          ],
        },
      },
    },
  },
})
