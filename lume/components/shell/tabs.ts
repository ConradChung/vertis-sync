import { Bot, CalendarDays, Orbit, ClipboardCheck, FlaskConical, Inbox, LayoutDashboard, ListChecks, Megaphone, Radar, Repeat2, Settings, ShieldCheck, Sheet, Sun, Upload, Users, type LucideIcon } from 'lucide-react'

/** The tab that carries the pending-approvals badge. */
export const APPROVALS_HREF = '/replies'

/**
 * Where a tab sits (owner, 2026-11-26: the app opens on the path to a paying
 * customer). `primary` is the daily work and the phone bottom bar; `volume`
 * is the numbered lead-volume flow, collapsed in the menu; `admin` is the
 * setup around it; `more` pages (Calendar, Overview, Approvals) sit under "More" in the sidebar.
 */
export type TabGroup = 'primary' | 'volume' | 'admin' | 'more'

export type Tab = { href: string; label: string; icon: LucideIcon; group: TabGroup; primary?: boolean }

/** Navigation, in menu order within each group. `primary` tabs sit in the phone bottom bar; the rest live under More. */
export const TABS: readonly Tab[] = [
  { href: '/today', label: 'Today', icon: Sun, group: 'primary', primary: true },
  // Live sits in the first group under Today but not in the phone's bottom bar (five tabs plus More); on a phone it is in the drawer.
  { href: '/live', label: 'Live', icon: Orbit, group: 'primary' },
  { href: '/signals', label: 'Signals', icon: Radar, group: 'primary', primary: true },
  { href: '/crm', label: 'Pipeline', icon: Users, group: 'primary', primary: true },
  { href: '/replies', label: 'Replies', icon: Inbox, group: 'primary', primary: true },
  { href: '/agent', label: 'Agent', icon: Bot, group: 'primary', primary: true },
  { href: '/import', label: 'Import', icon: Upload, group: 'volume' },
  { href: '/import/leads', label: 'Leads', icon: Sheet, group: 'volume' },
  { href: '/progress', label: 'Progress', icon: ShieldCheck, group: 'volume' },
  { href: '/rotate', label: 'Rotate', icon: Repeat2, group: 'volume' },
  { href: '/campaigns', label: 'Campaigns', icon: Megaphone, group: 'volume' },
  { href: '/playground', label: 'Playground', icon: FlaskConical, group: 'admin' },
  { href: '/operator', label: 'Operator', icon: ClipboardCheck, group: 'admin' },
  { href: '/settings', label: 'Settings', icon: Settings, group: 'admin' },
  // Their work moved into Today and Replies; the pages stay (and /actions/<id> links keep working).
  { href: '/calendar', label: 'Calendar', icon: CalendarDays, group: 'more' },
  { href: '/overview', label: 'Overview', icon: LayoutDashboard, group: 'more' },
  { href: '/actions', label: 'Approvals', icon: ListChecks, group: 'more' },
]

/** Leads lives under /import but is its own tab: Import isn't highlighted on it. */
export const isActiveTab = (pathname: string, href: string) =>
  href === '/import' && (pathname === '/import/leads' || pathname.startsWith('/import/leads/'))
    ? false
    : pathname === href || pathname.startsWith(`${href}/`)
