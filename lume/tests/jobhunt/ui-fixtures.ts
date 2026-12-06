import {
  PROGRESS_METRICS,
  type CompanyDetail,
  type DayPoint,
  type RoleCounts,
  type RoleRow,
  type RolesResponse,
  type SummaryResponse,
} from '@/lib/jobhunt/contract'

/** Typed fixtures that satisfy the contract: the page is built and tested against these, not the live routes. */

export const FULL_ROW: RoleRow = {
  id: 'r1',
  company: { key: 'planhat', name: 'Planhat', website: 'https://planhat.com', linkedin: 'https://www.linkedin.com/company/planhat', referral: true, size: 'medium' },
  role: { title: 'GTM Engineer, Field Engineering', url: 'https://jobs.example.com/planhat/1', summary: 'Builds sales tooling and demo environments' },
  category: { tier: 1, label: 'GTM Eng', basis: 'posting' },
  status: 'new',
  postedAt: '2026-11-30',
  live: 'live',
  location: 'New York, NY',
  fit: { level: 'passes', flags: [] },
  peopleCount: 3,
}

/** Blocked: no tier, flags, not live, no people, no links, not a referral. */
export const BLOCKED_ROW: RoleRow = {
  id: 'r2',
  company: { key: 'aleph', name: 'Aleph', website: null, linkedin: null, referral: false, size: null },
  role: { title: 'Sales Operations Manager', url: null, summary: null },
  category: { tier: null, label: 'Sales Ops', basis: 'posting' },
  status: 'applied',
  postedAt: '2026-11-29',
  live: 'not_live',
  location: 'United States',
  fit: { level: 'flagged', flags: ['Mid-level role', 'Onsite'] },
  peopleCount: 0,
}

/** Title only, never checked for liveness, no date and no location. */
export const TITLE_ONLY_ROW: RoleRow = {
  id: 'r3',
  company: { key: 'terra', name: 'Terra Security', website: 'https://terra.example', linkedin: null, referral: false, size: 'small' },
  role: { title: 'Associate GTM Engineer, AI', url: 'https://jobs.example.com/terra/3', summary: 'The title suggests an associate-level GTM engineer' },
  category: { tier: 2, label: 'SDR/BDR', basis: 'title_only' },
  status: 'reached_out',
  postedAt: null,
  live: 'unchecked',
  location: null,
  fit: { level: 'passes', flags: [] },
  peopleCount: 1,
}

export const UNCERTAIN_ROW: RoleRow = {
  id: 'r4',
  company: { key: 'genius', name: 'Genius AI', website: null, linkedin: 'https://www.linkedin.com/company/genius', referral: false, size: 'large' },
  role: { title: 'RevOps Analyst', url: 'https://jobs.example.com/genius/4', summary: 'Owns the revenue systems' },
  category: { tier: 3, label: 'RevOps', basis: 'uncertain' },
  status: 'offer',
  postedAt: '2025-10-02',
  live: 'live',
  location: 'Remote',
  fit: { level: 'passes', flags: [] },
  peopleCount: 12,
}

export const ROWS: RoleRow[] = [FULL_ROW, BLOCKED_ROW, TITLE_ONLY_ROW, UNCERTAIN_ROW]

export const COUNTS: RoleCounts = {
  tier: { tier1: 81, tier2: 14, tier3: 0, blocked: 441, all: 106 },
  fit: { passes: 81, flagged: 0, all: 81 },
  people: { all: 81, none: 3, has: 78 },
  section: { all: 81, main: 17, referrals: 65 },
  status: { any: 81, new: 81, reached_out: 0, applied: 0, interviewing: 0, offer: 0, rejected: 0, not_a_fit: 0 },
  size: { all: 81, small: 7, medium: 29, large: 45 },
}

export const rolesResponse = (over: Partial<RolesResponse> = {}): RolesResponse => ({ rows: ROWS, counts: COUNTS, shown: 81, total: 547, nextCursor: null, ...over })

export const detail = (over: Partial<CompanyDetail> = {}): CompanyDetail => ({
  key: 'planhat',
  name: 'Planhat',
  roles: [FULL_ROW],
  notes: 'Series B. Met the founder at a meetup.',
  people: [
    {
      id: 'p1',
      name: 'Ada Lovelace',
      title: 'Head of Sales',
      linkedin: 'https://www.linkedin.com/in/ada',
      relation: 'UCLA alum',
      note: { text: 'Hi Ada, fellow Bruin here.', status: 'drafted' },
      status: null,
    },
    { id: 'p2', name: 'Grace Hopper', title: null, linkedin: null, relation: null, note: null, status: null },
  ],
  ...over,
})

export function series(values: number[]): DayPoint[] {
  return values.map((value, i) => ({ day: `2026-11-${String(i + 1).padStart(2, '0')}`, value }))
}

/** Six stats in the contract's order: some with history, some with none. */
export const SUMMARY: SummaryResponse = {
  stats: PROGRESS_METRICS.map((metric, i) => ({
    metric,
    value: 10 + i,
    detail: i === 0 ? 'T1 55 · T2 16 · T3 0' : null,
    series: i % 2 === 0 ? series([0, 2, 5, 1, 4, 9]) : [],
  })),
  spend: { total: 14.33, parts: [{ label: 'Exa', usd: 7.75 }, { label: 'Claude', usd: 6.58 }] },
  updatedAt: '2026-12-05T18:00:00.000Z',
}
