import { Navigate, NavLink, useParams } from 'react-router'
import { PageHeader } from '@/components/layout/page-header'
import { useChosenTab } from '@/lib/hooks'
import { ActivitySection } from './activity-section'
import { GeneralSection } from './general-section'
import { SmsSection } from './sms-section'
import { UsersSection } from './users-section'

const SECTIONS = [
  { path: 'general', label: 'General and reminders', content: GeneralSection },
  { path: 'sms', label: 'SMS service', content: SmsSection },
  { path: 'users', label: 'Staff accounts', content: UsersSection },
  { path: 'activity', label: 'Activity log', content: ActivitySection },
]

export default function SettingsPage() {
  const { section = 'general' } = useParams()
  const tabs = useChosenTab(section)
  const current = SECTIONS.find(({ path }) => path === section)
  if (!current) return <Navigate to="/settings" replace />
  const Content = current.content
  return (
    <>
      <PageHeader title="Settings" />
      <div ref={tabs} className="relative mb-5 overflow-x-auto border-b border-line">
        <nav aria-label="Settings" className="flex min-w-max gap-1">
          {SECTIONS.map(({ path, label }) => (
            <NavLink
              key={path} to={path === 'general' ? '/settings' : `/settings/${path}`} end
              className="-mb-px border-b-2 border-transparent px-3 py-2.5 font-medium text-muted -outline-offset-2 hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-ink"
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
      <Content />
    </>
  )
}
