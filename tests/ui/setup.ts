import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { reset } from './fake-supabase'

// Component tests never talk to a real project. "@/lib/supabase" is replaced by a stand-in.
vi.mock('@/lib/supabase', () => import('./fake-supabase'))
// They run without a .env file, too.
vi.mock('@/lib/env', () => ({ env: { supabaseUrl: 'https://project.supabase.example', supabaseKey: 'sb_publishable_example', region: undefined } }))

// Parts of the browser that jsdom does not have.
HTMLDialogElement.prototype.showModal = function showModal() { this.open = true }
HTMLDialogElement.prototype.close = function close() { this.open = false }
Element.prototype.scrollTo = () => undefined
window.scrollTo = (() => undefined) as typeof window.scrollTo
window.ResizeObserver = class {
  observe() { /* no layout in jsdom */ }
  unobserve() { /* no layout in jsdom */ }
  disconnect() { /* no layout in jsdom */ }
}

beforeEach(() => {
  reset()
  localStorage.clear()
})
afterEach(cleanup)
