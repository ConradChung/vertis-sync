// Job hunt in Lume: the shared contract between the data layer and the page.
// Both the data worker and the UI worker add this file, byte for byte, as
// lume/lib/jobhunt/contract.ts. Do not edit it in one branch only; if it needs
// to change, ask the coordinator so both sides change together.

export type JobTier = 1 | 2 | 3
export type TierKey = 'tier1' | 'tier2' | 'tier3' | 'blocked' | 'all'
export type FitKey = 'passes' | 'flagged' | 'all'
export type PeopleKey = 'all' | 'none' | 'has'
export type SectionKey = 'all' | 'main' | 'referrals'
export type SizeKey = 'all' | 'small' | 'medium' | 'large'

/** The role's status, owned by the tracker. Order is the order shown in the filter row. */
export const ROLE_STATUSES = ['new', 'reached_out', 'applied', 'interviewing', 'offer', 'rejected', 'not_a_fit'] as const
export type RoleStatus = (typeof ROLE_STATUSES)[number]
export type StatusKey = RoleStatus | 'any'

export const ROLE_STATUS_LABEL: Record<RoleStatus, string> = {
  new: 'New',
  reached_out: 'Reached out',
  applied: 'Applied',
  interviewing: 'Interviewing',
  offer: 'Offer',
  rejected: 'Rejected',
  not_a_fit: 'Not a fit',
}

/** Whether the posting is still up. */
export type Liveness = 'live' | 'not_live' | 'unchecked'

/** How the category was decided: from the real posting, from the title alone, or uncertain. */
export type CategoryBasis = 'posting' | 'title_only' | 'uncertain'

export interface RoleRow {
  /** Job row id in the tracker. */
  id: string
  company: {
    /** Stable key for the company (the tracker's own key; used to open its people). */
    key: string
    name: string
    website: string | null
    linkedin: string | null
    /** True when the row sits under the sheet's Referrals section. */
    referral: boolean
    /** Owner's size bands: small under 30, medium 30-100, large over 100. Null when unknown. */
    size: Exclude<SizeKey, 'all'> | null
  }
  role: {
    title: string
    /** Link to the posting. */
    url: string | null
    /** One line on what the role is (classifier's reason or summary). Third-party text: show as text only. */
    summary: string | null
  }
  category: {
    /** Null when the role is blocked or outside the three tiers. */
    tier: JobTier | null
    /** Short label, e.g. "GTM Eng", "SDR/BDR", "RevOps", or the blocked category's name. */
    label: string
    basis: CategoryBasis
  }
  status: RoleStatus
  /** ISO date (YYYY-MM-DD) or null. */
  postedAt: string | null
  live: Liveness
  location: string | null
  fit: {
    level: 'passes' | 'flagged' | 'blocked'
    /** Human-readable flags, e.g. "Mid-level role". Empty when it simply passes. */
    flags: string[]
  }
  /** People found at the company. */
  peopleCount: number
}

export interface RoleFilters {
  tier: TierKey
  fit: FitKey
  people: PeopleKey
  section: SectionKey
  status: StatusKey
  size: SizeKey
  /** Free text over company, role, location and person. */
  q: string
}

export const DEFAULT_ROLE_FILTERS: RoleFilters = { tier: 'tier1', fit: 'passes', people: 'all', section: 'all', status: 'any', size: 'all', q: '' }

/**
 * Counts for every filter chip, computed the way the tracker does it: each group's
 * counts respect the OTHER groups' current selections, so the numbers on the chips
 * are what you would see after clicking them.
 */
export interface RoleCounts {
  tier: Record<TierKey, number>
  fit: Record<FitKey, number>
  people: Record<PeopleKey, number>
  section: Record<SectionKey, number>
  status: Record<StatusKey, number>
  size: Record<SizeKey, number>
}

/** GET /api/jobhunt/roles?tier=&fit=&people=&section=&status=&size=&q=&cursor=&limit= */
export interface RolesResponse {
  rows: RoleRow[]
  counts: RoleCounts
  /** Rows matching the filters. */
  shown: number
  /** All roles in the tracker. */
  total: number
  nextCursor: string | null
}

export interface PersonRow {
  id: string
  name: string
  title: string | null
  linkedin: string | null
  /** Why this person: e.g. "UCLA alum", "Recruiter", "Sales leader", "Founder". */
  relation: string | null
  /** The drafted connection note, if any. Emails and phone numbers are never returned. */
  note: { text: string; status: 'drafted' | 'approved' | 'exported' | 'sent' | null } | null
  status: string | null
}

/** GET /api/jobhunt/companies/[key] */
export interface CompanyDetail {
  key: string
  name: string
  roles: RoleRow[]
  people: PersonRow[]
  /** Free-text notes the owner keeps on the company. */
  notes: string | null
}

/** PATCH /api/jobhunt/roles/[id] with { status } */
export interface RoleStatusUpdate {
  status: RoleStatus
}

/** One point per day, oldest first, for the dot-matrix charts. */
export interface DayPoint {
  /** YYYY-MM-DD in America/Los_Angeles. */
  day: string
  value: number
}

export const PROGRESS_METRICS = ['ready_to_send', 'contacted', 'replied', 'applied', 'interviewing', 'roles_added'] as const
export type ProgressMetric = (typeof PROGRESS_METRICS)[number]

export const PROGRESS_LABEL: Record<ProgressMetric, string> = {
  ready_to_send: 'Ready to send',
  contacted: 'Contacted',
  replied: 'Replied',
  applied: 'Applied',
  interviewing: 'Interviewing',
  roles_added: 'Roles added',
}

export interface ProgressStat {
  metric: ProgressMetric
  /** The headline number now. */
  value: number
  /** One quiet line under the label, e.g. "T1 55 · T2 16 · T3 0". Null when there is nothing to add. */
  detail: string | null
  /** Daily history for the last 56 days. Empty array when the tracker keeps no history for this metric. */
  series: DayPoint[]
}

/** GET /api/jobhunt/summary */
export interface SummaryResponse {
  stats: ProgressStat[]
  /** Spend to date in USD, by provider, for a single quiet line (not a card). */
  spend: { total: number; parts: { label: string; usd: number }[] } | null
  /** When the tracker's data was last changed, ISO timestamp. */
  updatedAt: string | null
}
