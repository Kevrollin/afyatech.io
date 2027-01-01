import { Status } from '@/components/ui/status'
import { reviewStatus } from '@/lib/labels'
import type { Template } from './api'

/** The review status, and whether mothers can receive the text right now. */
export function ContentStatus({ version, oneLine }: { version?: Template; oneLine?: boolean }) {
  if (!version) return <span className="text-muted">Not written</span>
  if (oneLine) {
    const { label, tone } = reviewStatus[version.review_status]
    return <Status label={`${label}, ${version.is_published ? 'published' : 'not published'}`} tone={tone} />
  }
  return (
    <span className="block">
      <Status {...reviewStatus[version.review_status]} />
      <span className="block pl-4 text-[0.9375rem] text-muted">{version.is_published ? 'Published' : 'Not published'}</span>
    </span>
  )
}
