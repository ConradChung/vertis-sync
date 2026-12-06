import { blocks, companyFit, fitTrack, rollupStatus, sizeBand, tierOf, TRACK_RANK, type FitFlag, type FitInput, type FitTrack, type SizeBand } from './rules'

/** A tracker `jobs` row, only the columns Lume reads. */
export interface TrackerJob extends FitInput {
  id: number
  company_key: string
  company: string
  title: string | null
  link: string
  fit_tier: number | null
  status: string
  company_website: string | null
  company_linkedin: string | null
  company_employees: number | null
  company_size: string | null
  posted_at: string | null
  liveness: string | null
  section: 'main' | 'referrals'
  location: string | null
  notes: string | null
  classify_cost: string | null
  classify_reason: string | null
  classify_title_only: string | null
  classify_method: string | null
  created_at: string
  status_changed_at: string | null
  updated_at: string | null
}

/** A tracker `people` row, without emails, phones or follow-up text. */
export interface TrackerPerson {
  id: number
  company_key: string
  full_name: string
  title: string | null
  linkedin_url: string
  branch: string
  rank: number | null
  is_ucla: boolean
  in_blockchain_ucla: boolean
  outreach_status: string
  last_contacted_at: string | null
  draft_cost_usd: number | null
  updated_at: string | null
}

export interface Company {
  key: string
  name: string
  website: string | null
  linkedin: string | null
  band: SizeBand
  /** All roles, best fit first. */
  roles: TrackerJob[]
  roleFlags: Map<number, FitFlag[]>
  roleTracks: Map<number, FitTrack>
  people: TrackerPerson[]
  primary: TrackerJob
  flags: FitFlag[]
  passes: boolean
  override: boolean
  fitTrack: FitTrack
  /** Tier the company sits in: its primary role's track when it passes (or is overridden), else blocked. */
  track: FitTrack
  sections: ('main' | 'referrals')[]
  latestPosted: string | null
  home: boolean
  claudeSpend: number
}

const first = <K extends keyof TrackerJob>(roles: TrackerJob[], k: K) => roles.find((r) => r[k] != null)?.[k] ?? null

/** Group job rows into companies the way the tracker's page does (lib/people/companies.ts). */
export function buildCompanies(jobs: TrackerJob[], people: TrackerPerson[], overrides: Set<string> = new Set(), holds: Map<string, string> = new Map()): Company[] {
  const groups = new Map<string, TrackerJob[]>()
  for (const j of jobs) {
    const g = groups.get(j.company_key)
    if (g) g.push(j)
    else groups.set(j.company_key, [j])
  }
  const out = new Map<string, Company>()
  for (const [key, roles] of groups) {
    const fit = companyFit(roles, overrides.has(key), holds.get(key) ?? null)
    out.set(key, {
      key,
      name: roles[0].company,
      website: first(roles, 'company_website') as string | null,
      linkedin: first(roles, 'company_linkedin') as string | null,
      band: sizeBand(first(roles, 'company_employees') as number | null, first(roles, 'company_size') as string | null),
      roles: fit.ranked.map((r) => r.role),
      roleFlags: new Map(fit.ranked.map((r) => [r.role.id, r.flags])),
      roleTracks: new Map(fit.ranked.map((r) => [r.role.id, r.track])),
      people: [],
      primary: fit.primary as TrackerJob,
      flags: fit.flags,
      passes: fit.passes,
      override: fit.override,
      fitTrack: fit.track,
      track: fit.passes || fit.override ? fit.track : 'blocked',
      sections: [...new Set(roles.map((r) => r.section))],
      latestPosted: roles.map((r) => r.posted_at ?? '').sort().pop() || null,
      home: fit.home,
      claudeSpend: roles.reduce((n, r) => n + (Number(r.classify_cost) || 0), 0),
    })
  }
  for (const p of people) {
    const c = out.get(p.company_key)
    if (!c) continue
    c.people.push(p)
    c.claudeSpend += Number(p.draft_cost_usd) || 0
  }
  // The tracker's page order: Blockchain @ UCLA alumni first, then tier, NYC roles, newest postings, name.
  return [...out.values()].sort(
    (a, b) =>
      Number(b.people.some((p) => p.branch === 'blockchain_ucla')) - Number(a.people.some((p) => p.branch === 'blockchain_ucla')) ||
      TRACK_RANK[a.passes ? a.fitTrack : 'blocked'] - TRACK_RANK[b.passes ? b.fitTrack : 'blocked'] ||
      Number(b.home) - Number(a.home) ||
      (b.latestPosted ?? '').localeCompare(a.latestPosted ?? '') ||
      a.name.localeCompare(b.name)
  )
}

export { blocks, fitTrack, rollupStatus, tierOf }
