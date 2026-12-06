import type { FitKey, PeopleKey, RoleCounts, RoleFilters, SectionKey, SizeKey, StatusKey, TierKey } from './contract'
import { ROLE_STATUSES } from './contract'
import type { Company } from './model'
import { dbStatus } from './status-map'
import { rollupStatus } from './rules'

const passing = (c: Company) => c.passes || c.override

const TESTS = {
  tier: (c: Company, v: TierKey) => v === 'all' || (v === 'blocked' ? c.track === 'blocked' : c.track === { tier1: 'gtm_eng', tier2: 'sdr', tier3: 'revops' }[v]),
  fit: (c: Company, v: FitKey) => v === 'all' || (v === 'passes' ? passing(c) : !passing(c)),
  people: (c: Company, v: PeopleKey) => v === 'all' || (v === 'none' ? c.people.length === 0 : c.people.length > 0),
  section: (c: Company, v: SectionKey) => v === 'all' || c.sections.includes(v),
  status: (c: Company, v: StatusKey) => v === 'any' || rollupStatus(c.roles) === dbStatus(v),
  size: (c: Company, v: SizeKey) => v === 'all' || c.band === v,
  q: (c: Company, v: string) => {
    const q = v.trim().toLowerCase()
    return (
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.roles.some((r) => (r.title ?? '').toLowerCase().includes(q) || (r.location ?? '').toLowerCase().includes(q)) ||
      c.people.some((p) => p.full_name.toLowerCase().includes(q))
    )
  },
}
type Group = keyof typeof TESTS

export function matches(c: Company, f: RoleFilters): boolean {
  return (Object.keys(TESTS) as Group[]).every((g) => (TESTS[g] as (c: Company, v: unknown) => boolean)(c, f[g]))
}

export const applyFilters = (companies: Company[], f: RoleFilters) => companies.filter((c) => matches(c, f))

/** Rows that would show if `group` were set to `value`: that group's selection is replaced, the others still apply. */
function countFor<G extends Group>(companies: Company[], f: RoleFilters, group: G, value: RoleFilters[G]): number {
  const g = { ...f, [group]: value }
  return companies.filter((c) => matches(c, g)).length
}

/**
 * Tier chip count, as the tracker does it (countTiers): clicking Blocked switches the fit
 * filter to All (Blocked never overlaps Passes), and any tier choice that would leave the
 * table empty does too. So Blocked reads 441 while the page still shows Passes.
 */
function tierCount(companies: Company[], f: RoleFilters, tier: TierKey): number {
  let fit = f.fit
  if (fit !== 'all') {
    if (tier === 'blocked') fit = 'all'
    else if (countFor(companies, f, 'tier', tier) === 0) fit = 'all'
  }
  return companies.filter((c) => matches(c, { ...f, tier, fit })).length
}

const TIER_KEYS: TierKey[] = ['tier1', 'tier2', 'tier3', 'blocked', 'all']
const FIT_KEYS: FitKey[] = ['passes', 'flagged', 'all']
const PEOPLE_KEYS: PeopleKey[] = ['all', 'none', 'has']
const SECTION_KEYS: SectionKey[] = ['all', 'main', 'referrals']
const STATUS_KEYS: StatusKey[] = ['any', ...ROLE_STATUSES]
const SIZE_KEYS: SizeKey[] = ['all', 'small', 'medium', 'large']

function record<K extends string>(keys: K[], n: (k: K) => number): Record<K, number> {
  return Object.fromEntries(keys.map((k) => [k, n(k)])) as Record<K, number>
}

export function chipCounts(companies: Company[], f: RoleFilters): RoleCounts {
  return {
    tier: record(TIER_KEYS, (k) => tierCount(companies, f, k)),
    fit: record(FIT_KEYS, (k) => countFor(companies, f, 'fit', k)),
    people: record(PEOPLE_KEYS, (k) => countFor(companies, f, 'people', k)),
    section: record(SECTION_KEYS, (k) => countFor(companies, f, 'section', k)),
    status: record(STATUS_KEYS, (k) => countFor(companies, f, 'status', k)),
    size: record(SIZE_KEYS, (k) => countFor(companies, f, 'size', k)),
  }
}
