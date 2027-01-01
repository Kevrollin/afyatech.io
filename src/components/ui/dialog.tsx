import { X } from 'lucide-react'
import { type ReactNode, useId, useLayoutEffect, useRef } from 'react'
import { errorMessage } from '@/lib/errors'
import { Button, IconButton } from './button'
import { Notice } from './feedback'

/**
 * A dialog built on the browser's own <dialog>: it keeps the focus inside, closes with Escape and
 * gives the focus back afterwards. Render it only while it is open.
 */
export function Dialog({ title, onClose, children, wide = false, readOnly = false }: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
  /** Nothing can be typed in, so a click next to the dialog may close it without losing anything. */
  readOnly?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // A layout effect, because its clean-up runs while the dialog is still on the page. Only then does the
  // browser give the focus back to the button that opened it.
  useLayoutEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onPointerDown={(event) => { if (readOnly && event.target === ref.current) onClose() }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] overflow-y-auto rounded-lg bg-white p-0 text-body shadow-float ${wide ? 'max-w-3xl' : 'max-w-lg'}`}
    >
      <div className="flex items-center justify-between gap-4 border-b border-line py-2 pr-2 pl-5">
        <h2 id={titleId} className="text-lg">{title}</h2>
        <IconButton icon={X} label="Close" onClick={onClose} />
      </div>
      <div className="px-5 py-5">{children}</div>
    </dialog>
  )
}

/** The row of buttons at the bottom of a form or dialog. */
export function Actions({ children }: { children: ReactNode }) {
  return <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">{children}</div>
}

/** Asks before something that cannot easily be undone. A failure is shown inside, where the reader is looking. */
export function ConfirmDialog({ title, children, confirm, danger = false, busy, error, onConfirm, onClose }: {
  title: string
  children: ReactNode
  confirm: string
  danger?: boolean
  busy?: boolean
  error?: unknown
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="space-y-3">
        {children}
        {error ? <Notice tone="bad">{errorMessage(error)}</Notice> : null}
      </div>
      <Actions>
        <Button onClick={onClose}>Go back</Button>
        <Button variant={danger ? 'danger' : 'primary'} busy={busy} onClick={onConfirm}>{confirm}</Button>
      </Actions>
    </Dialog>
  )
}
