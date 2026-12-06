import { Briefcase, type LucideIcon } from 'lucide-react'
import { TABS, isActiveTab, type Tab } from '@/components/shell/tabs'
import { SIGNAL_TABS, tabOf } from '@/components/signals/SignalsNav'

/**
 * The menu in three groups (owner, 2026-11-26): the five primary tabs (the
 * path to a paying customer), the collapsed Volume group and Admin.
 *
 * GTM-18: Volume keeps the lead's five numbered steps (lib/leads/steps.ts):
 * 1 Imported (Import), 2 Combined and 3 Filtered (both on Lead lists),
 * 4 Validated (Progress), 5 In campaign (Campaigns). Rotate sits in the group
 * between Progress and Campaigns as a tool, not a step. Alt + the step's
 * first digit jumps to it (Alt+3 also opens Lead lists).
 */
const STEPS: Record<string, string> = { '/import': '1', '/import/leads': '2–3', '/progress': '4', '/campaigns': '5' }

/** Alt + key jumps to a tab from anywhere on desktop (flow steps use Alt + their number). Keyed by label so a tab keeps its key when its page moves. */
const KEYS: Record<string, string> = { Today: 'D', Signals: 'G', Pipeline: 'L', Replies: 'Y', Agent: 'A', Rotate: 'T', Playground: 'P', Operator: 'R', Settings: 'S', Calendar: 'K', Overview: 'O', Live: 'V' }

/** A letter from before the regroup still lands on the same work: ⌥C (CRM) is Pipeline. */
const KEY_ALIASES: Record<string, string> = { C: 'L' }

/** `step` is the step text shown beside a flow tab ("1", "2–3"). */
export type NavTab = Tab & { step?: string; key?: string }

const withKeys = (t: Tab): NavTab => {
  const step = STEPS[t.href]
  return step ? { ...t, step, key: step.charAt(0) } : { ...t, key: KEYS[t.label] }
}
const group = (g: Tab['group']): NavTab[] => TABS.filter((t) => t.group === g).map(withKeys)

/** Today, Signals, Pipeline, Replies, Agent. */
export const PRIMARY: NavTab[] = group('primary')
/** Import, Leads, Progress, Rotate, Campaigns: the numbered volume flow with Rotate in place. */
export const VOLUME: NavTab[] = group('volume')
/** Playground, Operator, Settings. */
export const ADMIN: NavTab[] = group('admin')
/** Calendar, Overview, Approvals: under "More" in the sidebar. */
export const MORE: NavTab[] = group('more')

/** Every tab in menu order. */
export const NAV: NavTab[] = [...PRIMARY, ...VOLUME, ...ADMIN, ...MORE]

/** The numbered steps alone (1 Import … 5 Campaigns). */
export const FLOW: NavTab[] = VOLUME.filter((t) => t.step)

/** "4 Progress" for a flow tab, the bare label otherwise. */
export const navLabel = (t: NavTab) => (t.step ? `${t.step} ${t.label}` : t.label)

/** The tab an Alt-chord (KeyboardEvent.code, layout-independent) points at. */
export function tabForChord(code: string): NavTab | undefined {
  const m = /^(?:Digit|Numpad)(\d)$/.exec(code) ?? /^Key([A-Z])$/.exec(code)
  if (!m) return undefined
  // Steps 2 and 3 share Lead lists, so Alt+3 lands there as well.
  const key = m[1] === '3' ? '2' : (KEY_ALIASES[m[1]] ?? m[1])
  return NAV.find((t) => t.key === key)
}

/** Signals' source tabs, shown as indented sub-items under Signals. */
export const SIGNAL_SUBS = SIGNAL_TABS

/** A link out of Lume, to the owner's separate job hunt tracker (opens in a new tab through /jobhunt/open). */
export type ExternalLink = NavTab & { external: true }

/** The job hunt pipeline page, inside Lume (the tracker's main table). */
export const JOBHUNT_PAGE: NavTab = { href: '/jobhunt', label: 'Pipeline', icon: Briefcase, group: 'more' }

/** Tier shortcuts under Pipeline: the same page with the tier filter set. */
export const JOBHUNT_TIERS = [
  { tier: 'tier1', label: 'Tier 1 · GTM Eng', href: '/jobhunt?tier=tier1' },
  { tier: 'tier2', label: 'Tier 2 · SDR/BDR', href: '/jobhunt?tier=tier2' },
  { tier: 'tier3', label: 'Tier 3 · RevOps', href: '/jobhunt?tier=tier3' },
] as const

/**
 * The separate job hunt tracker (~/job-hunt, its own app and sign-in), kept as
 * the last item: it still does people search, drafting and export. It opens
 * in a new tab through the owner-checked /jobhunt/open hop.
 */
const hop = (to: string) => `/jobhunt/open?to=${encodeURIComponent(to)}`
export const JOBHUNT_TRACKER: ExternalLink = { href: hop('/'), label: 'Open tracker', icon: Briefcase, group: 'more', external: true }

export const JOBHUNT: NavTab[] = [JOBHUNT_PAGE, JOBHUNT_TRACKER]

/** The sidebar's groups, in order. Only the first has no heading; Volume collapses. */
export type SidebarGroup = { id: 'main' | 'volume' | 'more' | 'jobhunt' | 'admin'; title?: string; collapsible?: boolean; tabs: NavTab[] }
export const SIDEBAR: SidebarGroup[] = [
  { id: 'main', tabs: PRIMARY },
  { id: 'volume', title: 'Volume', collapsible: true, tabs: VOLUME },
  { id: 'more', title: 'More', tabs: MORE },
  { id: 'jobhunt', title: 'Job hunt', tabs: JOBHUNT },
  { id: 'admin', title: 'Admin', tabs: ADMIN },
]

export type Crumb = { section: string; page: string; icon: LucideIcon }

const SECTION: Record<Tab['group'], string> = { primary: 'Workspace', volume: 'Volume', more: 'More', admin: 'Admin' }

/** The header's breadcrumb for a path (section › page, with the page's icon), or null off the menu. */
export function breadcrumbFor(pathname: string): Crumb | null {
  if (isActiveTab(pathname, JOBHUNT_PAGE.href)) return { section: 'Job hunt', page: 'Pipeline', icon: JOBHUNT_PAGE.icon }
  const tab = NAV.find((t) => isActiveTab(pathname, t.href))
  if (!tab) return null
  if (tab.href === '/signals') {
    const sub = SIGNAL_SUBS.find((t) => t.id === tabOf(pathname))
    return { section: 'Signals', page: sub?.label ?? 'All', icon: tab.icon }
  }
  return { section: SECTION[tab.group], page: tab.label, icon: tab.icon }
}
