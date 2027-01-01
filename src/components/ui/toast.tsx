import { CircleAlert, CircleCheck, X } from 'lucide-react'
import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react'
import { errorMessage } from '@/lib/errors'
import { ToastContext } from './use-toast'

interface Toast {
  id: number
  tone: 'good' | 'bad'
  text: string
}

/** Short confirmations at the bottom of the screen, also read out by screen readers. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const remove = useCallback((id: number) => setToasts((all) => all.filter((toast) => toast.id !== id)), [])
  const add = useCallback((tone: Toast['tone'], text: string) => {
    const id = nextId.current++
    setToasts((all) => [...all.slice(-2), { id, tone, text }])
    // Errors stay longer, because they usually ask the reader to do something.
    setTimeout(() => remove(id), tone === 'bad' ? 10_000 : 5_000)
  }, [remove])

  const value = useMemo(() => ({
    success: (text: string) => add('good', text),
    error: (error: unknown) => add('bad', typeof error === 'string' ? error : errorMessage(error)),
  }), [add])

  return (
    <ToastContext value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end">
        {toasts.map((toast) => (
          <div key={toast.id} className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-lg bg-ink py-3 pr-2 pl-4 text-white shadow-float sm:w-auto">
            {toast.tone === 'good'
              ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-[#8fd0ad]" aria-hidden />
              : <CircleAlert className="mt-0.5 size-5 shrink-0 text-[#f3a79f]" aria-hidden />}
            <p className="flex-1">{toast.text}</p>
            <button type="button" aria-label="Dismiss" className="rounded-md p-1 text-white/70 hover:text-white" onClick={() => remove(toast.id)}>
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  )
}
