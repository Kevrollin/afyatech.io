import { createContext, use } from 'react'

export const ToastContext = createContext<{ success: (text: string) => void; error: (error: unknown) => void } | null>(null)

export function useToast() {
  const value = use(ToastContext)
  if (!value) throw new Error('useToast needs a ToastProvider')
  return value
}
