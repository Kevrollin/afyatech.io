import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useDocumentTitle } from '@/lib/hooks'

export function PageHeader({ title, description, back, actions }: {
  title: string
  description?: ReactNode
  back?: { to: string; label: string }
  actions?: ReactNode
}) {
  useDocumentTitle(title)
  return (
    <header className="mb-5">
      {back && (
        <Link to={back.to} className="link mb-1 inline-flex items-center gap-1">
          <ChevronLeft className="size-4" aria-hidden />{back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-[1.625rem] leading-tight">{title}</h1>
          {description && <div className="mt-1 text-muted">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  )
}
