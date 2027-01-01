import { CircleAlert, CircleCheck, Info, type LucideIcon, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { errorMessage } from '@/lib/errors'
import { Button } from './button'

type NoticeTone = 'info' | 'good' | 'warn' | 'bad'
const NOTICE: Record<NoticeTone, { icon: LucideIcon; box: string; mark: string }> = {
  info: { icon: Info, box: 'border-line bg-white', mark: 'text-accent' },
  good: { icon: CircleCheck, box: 'border-good/25 bg-good-soft', mark: 'text-good' },
  warn: { icon: TriangleAlert, box: 'border-warn/25 bg-warn-soft', mark: 'text-warn' },
  bad: { icon: CircleAlert, box: 'border-bad/25 bg-bad-soft', mark: 'text-bad' },
}

export function Notice({ tone = 'info', title, children, action }: { tone?: NoticeTone; title?: string; children?: ReactNode; action?: ReactNode }) {
  const { icon: Icon, box, mark } = NOTICE[tone]
  return (
    <div className={`flex gap-3 rounded-lg border px-4 py-3 ${box}`} role={tone === 'bad' ? 'alert' : undefined}>
      <Icon className={`mt-0.5 size-5 shrink-0 ${mark}`} aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold text-ink">{title}</p>}
        {children && <div className="text-body">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Notice tone="bad" title="This could not be loaded" action={onRetry && <Button size="sm" onClick={onRetry}>Try again</Button>}>
      {errorMessage(error)}
    </Notice>
  )
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-muted">{children}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}

/** Grey lines in the shape of a list, shown while it loads. */
export function LoadingRows({ rows = 6 }: { rows?: number }) {
  return (
    <div role="status" className="divide-y divide-line">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex animate-pulse gap-6 px-4 py-4" aria-hidden>
          <div className="h-4 w-1/4 rounded-sm bg-line" />
          <div className="h-4 w-1/5 rounded-sm bg-line/70" />
          <div className="h-4 w-1/3 rounded-sm bg-line/50" />
        </div>
      ))}
    </div>
  )
}

export function LoadingPage() {
  return (
    <div className="grid min-h-64 place-items-center text-muted" role="status">Loading…</div>
  )
}
