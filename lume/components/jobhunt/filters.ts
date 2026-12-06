import {
  DEFAULT_ROLE_FILTERS,
  ROLE_STATUSES,
  ROLE_STATUS_LABEL,
  type FitKey,
  type PeopleKey,
  type RoleFilters,
  type SectionKey,
  type SizeKey,
  type StatusKey,
  type TierKey,
} from '@/lib/jobhunt/contract'

export type ChipOption<K extends string> = { key: K; label: string }

export const TIER_OPTIONS: ChipOption<TierKey>[] = [
  { key: 'tier1', label: 'Tier 1 · GTM Eng' },
  { key: 'tier2', label: 'Tier 2 · SDR/BDR' },
  { key: 'tier3', label: 'Tier 3 · RevOps' },
  { key: 'blocked', label: 'Blocked' },
  { key: 'all', label: 'All' },
]
export const FIT_OPTIONS: ChipOption<FitKey>[] = [
  { key: 'passes', label: 'Passes' },
  { key: 'flagged', label: 'Flagged' },
  { key: 'all', label: 'All' },
]
export const PEOPLE_OPTIONS: ChipOption<PeopleKey>[] = [
  { key: 'all', label: 'All' },
  { key: 'none', label: 'No people' },
  { key: 'has', label: 'Has people' },
]
export const SECTION_OPTIONS: ChipOption<SectionKey>[] = [
  { key: 'all', label: 'All' },
  { key: 'main', label: 'Main' },
  { key: 'referrals', label: 'Referrals' },
]
export const STATUS_OPTIONS: ChipOption<StatusKey>[] = [
  { key: 'any', label: 'Any status' },
  ...ROLE_STATUSES.map((s) => ({ key: s as StatusKey, label: ROLE_STATUS_LABEL[s] })),
]
export const SIZE_OPTIONS: ChipOption<SizeKey>[] = [
  { key: 'all', label: 'All sizes' },
  { key: 'small', label: 'Small · under 30' },
  { key: 'medium', label: 'Medium · 30-100' },
  { key: 'large', label: 'Large · 100+' },
]

const GROUPS = ['tier', 'fit', 'people', 'section', 'status', 'size'] as const

const VALID: Record<(typeof GROUPS)[number], readonly string[]> = {
  tier: TIER_OPTIONS.map((o) => o.key),
  fit: FIT_OPTIONS.map((o) => o.key),
  people: PEOPLE_OPTIONS.map((o) => o.key),
  section: SECTION_OPTIONS.map((o) => o.key),
  status: STATUS_OPTIONS.map((o) => o.key),
  size: SIZE_OPTIONS.map((o) => o.key),
}

type Params = { get(name: string): string | null }

/** Filters from a URL query: anything missing or not a known value falls back to the default view (Tier 1, passes). */
export function parseFilters(params: Params): RoleFilters {
  const out: Record<string, string> = { ...DEFAULT_ROLE_FILTERS }
  for (const k of GROUPS) {
    const v = params.get(k)
    if (v && VALID[k].includes(v)) out[k] = v
  }
  out.q = (params.get('q') ?? '').trim().slice(0, 120)
  return out as unknown as RoleFilters
}

/** The query string for a view: only what differs from the default, so /jobhunt is the default view. */
export function filtersToQuery(f: RoleFilters): string {
  const p = new URLSearchParams()
  for (const k of GROUPS) if (f[k] !== DEFAULT_ROLE_FILTERS[k]) p.set(k, f[k])
  if (f.q.trim()) p.set('q', f.q.trim())
  return p.toString()
}

/** The data route's query for these filters (every filter explicit) plus a cursor. */
export function rolesApiUrl(f: RoleFilters, cursor?: string | null, limit = 50): string {
  const p = new URLSearchParams({ tier: f.tier, fit: f.fit, people: f.people, section: f.section, status: f.status, size: f.size })
  if (f.q.trim()) p.set('q', f.q.trim())
  p.set('limit', String(limit))
  if (cursor) p.set('cursor', cursor)
  return `/api/jobhunt/roles?${p.toString()}`
}
