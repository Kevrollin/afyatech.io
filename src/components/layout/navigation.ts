import {
  BellRing, BookOpenText, Building2, CalendarDays, CalendarHeart, ChartColumn, LayoutDashboard, type LucideIcon, MessagesSquare, Settings,
  Smartphone, Users,
} from 'lucide-react'
import type { Enums } from '@/lib/supabase'

type Role = Enums['app_role']
export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  roles: Role[]
}

const CARE: Role[] = ['admin', 'health_worker']
const ALL: Role[] = ['admin', 'health_worker', 'content_reviewer']

export const navigation: { label?: string; items: NavItem[] }[] = [
  { items: [{ to: '/', label: 'Overview', icon: LayoutDashboard, roles: CARE }] },
  {
    label: 'Care',
    items: [
      { to: '/mothers', label: 'Mothers', icon: Users, roles: CARE },
      { to: '/pregnancies', label: 'Pregnancies', icon: CalendarHeart, roles: CARE },
      { to: '/appointments', label: 'Appointments', icon: CalendarDays, roles: CARE },
    ],
  },
  {
    label: 'Messaging',
    items: [
      { to: '/messages', label: 'SMS Centre', icon: MessagesSquare, roles: CARE },
      { to: '/reminders', label: 'Reminders', icon: BellRing, roles: CARE },
      { to: '/simulator', label: 'SMS simulator', icon: Smartphone, roles: CARE },
      { to: '/content', label: 'Health content', icon: BookOpenText, roles: ALL },
    ],
  },
  {
    label: 'Management',
    items: [
      { to: '/facilities', label: 'Facilities', icon: Building2, roles: ALL },
      { to: '/reports', label: 'Reports', icon: ChartColumn, roles: CARE },
      { to: '/settings', label: 'Settings', icon: Settings, roles: ['admin'] },
    ],
  },
]
