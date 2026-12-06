/**
 * The tracker's fit rules, ported as-is from ~/job-hunt (lib/profile.ts constraints,
 * lib/jobs/fit.ts, lib/jobs/categories.ts, lib/people/size.ts). The tracker owns these
 * rules; if it changes them this file must follow. Pure functions, no I/O.
 */

export const CATEGORY_LABEL: Record<string, string> = {
  gtm_eng: 'GTM Eng',
  sdr: 'Sales – SDR/BDR',
  revops: 'RevOps',
  growth_eng_product: 'Growth Eng (product)',
  ae: 'Sales – AE',
  account_management: 'Account management',
  customer_success: 'Customer success',
  sales: 'Sales – other',
  partnerships_bd: 'Partnerships / BD',
  marketing: 'Marketing',
  engineering: 'Engineering',
  other: 'Other',
}

const CONSTRAINTS = {
  categoryLevels: {
    gtm_eng: 'pass',
    sdr: 'pass',
    revops: 'warn',
    growth_eng_product: 'block',
    marketing: 'block',
    ae: 'block',
    account_management: 'block',
    customer_success: 'block',
    sales: 'block',
    partnerships_bd: 'block',
    engineering: 'block',
    other: 'block',
  } as Record<string, 'pass' | 'warn' | 'block'>,
  tracks: {
    gtm_eng: { tier: 1, draft: true },
    sdr: { tier: 2, draft: true },
    revops: { tier: 3, draft: true },
  } as Record<string, { tier: number; draft: boolean }>,
  seniorityBlock: ['senior', 'director_plus'] as string[],
  seniorityWarn: ['mid'] as string[],
  homeLabel: 'NYC',
  homePattern: '\\b(new york|nyc|manhattan|brooklyn|queens|bronx|staten island)\\b',
  staffingPattern:
    '^(tenth revolution|ladders|fde times|robert half|jobot|insight global|teksystems|randstad|adecco|kforce|motion recruitment|hays|michael page|harnham|talentful|cybercoders|aerotek|kelly services|manpower|apex systems|vaco|beacon hill|lhh|hirewell|betts|bowen|frank recruitment|jefferson frank|nigel frank|mason frank|treehouse|underdog\\.io)\\b',
  staffingIndustry: '\\bstaffing\\b',
  agencyPattern: '^(demanddrive|the revenue architects)\\b',
  earliestStart: '2027-03-01',
}

export type FitTrack = 'gtm_eng' | 'sdr' | 'revops' | 'blocked'
export const TRACK_RANK: Record<FitTrack, number> = { gtm_eng: 0, sdr: 1, revops: 2, blocked: 3 }

export function fitTrack(category: string | null | undefined): FitTrack {
  return category && category in CONSTRAINTS.tracks ? (category as FitTrack) : 'blocked'
}

/** 1 GTM Eng, 2 SDR/BDR, 3 RevOps; 0 for blocked. */
export function tierOf(track: FitTrack): number {
  return track === 'blocked' ? 0 : (CONSTRAINTS.tracks[track]?.tier ?? 0)
}

export type SizeBand = 'small' | 'medium' | 'large'
const SMALL_MAX = 29
const MEDIUM_MAX = 100

/** Small < 30, medium 30-100, large > 100; falls back to the sheet's size text; unknown counts as medium. */
export function sizeBand(employees: number | null | undefined, sizeText?: string | null): SizeBand {
  if (typeof employees === 'number' && Number.isFinite(employees) && employees > 0) {
    if (employees <= SMALL_MAX) return 'small'
    if (employees <= MEDIUM_MAX) return 'medium'
    return 'large'
  }
  const nums = (sizeText ?? '').replace(/,/g, '').match(/\d+/g)?.map(Number) ?? []
  if (nums.length) {
    const lo = nums[0]
    const hi = nums[nums.length - 1]
    if (/\+/.test(sizeText ?? '') && lo > MEDIUM_MAX) return 'large'
    if (hi <= SMALL_MAX) return 'small'
    if (lo > MEDIUM_MAX) return 'large'
  }
  return 'medium'
}

export interface FitInput {
  title?: string | null
  category: string | null
  category_confidence: string | null
  seniority: string | null
  work_mode: string | null
  work_locations: string[] | null
  start_requirement: string | null
  start_date: string | null
  liveness?: string | null
  company_city?: string | null
  closing_required?: boolean | null
  company?: string | null
  industries?: string | null
}

export interface FitFlag {
  code: 'category' | 'seniority' | 'location' | 'start' | 'unclassified' | 'dead' | 'staffing' | 'agency' | 'hold'
  level: 'block' | 'warn' | 'info'
  message: string
}

const US = /\b(united states|usa|u\.s\.?a?\.?|us|remote|anywhere)\b/i
const US_PLACE =
  /\b(united states|usa|u\.s\.)|,\s*(A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b|\b(new york|nyc|brooklyn|san francisco|bay area|oakland|palo alto|mountain view|san jose|los angeles|seattle|austin|boston|chicago|denver|miami|atlanta|dallas|houston|philadelphia|washington|san diego|salt lake|phoenix|portland|minneapolis|nashville|raleigh|pittsburgh|detroit)\b/i

const GTM_ENGINEER_TITLE = /\b(gtm|go[- ]to[- ]market)\s+engineer/i
const MANAGER_TITLE = /\b(manager|head|director|lead|vp|vice president|supervisor)\b/i

function categoryLevel(job: Pick<FitInput, 'category' | 'category_confidence' | 'title'>): { level: 'warn' | 'block'; message: string } | null {
  const cat = job.category ?? ''
  const label = CATEGORY_LABEL[cat] ?? cat
  if (cat === 'revops' && job.category_confidence === 'low' && GTM_ENGINEER_TITLE.test(job.title ?? '')) {
    return { level: 'warn', message: 'Titled GTM Engineer, classified RevOps (low confidence)' }
  }
  const level = CONSTRAINTS.categoryLevels[cat] ?? 'block'
  if (level === 'pass') return null
  if (level === 'warn') return { level, message: `${label} track` }
  return { level: 'block', message: `Category is ${label}, not GTM Eng or SDR` }
}

function isStaffing(job: Pick<FitInput, 'company' | 'industries'>): boolean {
  const name = (job.company ?? '').trim()
  if (name && new RegExp(CONSTRAINTS.staffingPattern, 'i').test(name)) return true
  return !!(job.industries && new RegExp(CONSTRAINTS.staffingIndustry, 'i').test(job.industries))
}

export function isHomeRole(job: Pick<FitInput, 'work_locations' | 'company_city'>): boolean {
  const home = new RegExp(CONSTRAINTS.homePattern, 'i')
  return (job.work_locations ?? []).some((l) => home.test(l)) || home.test(job.company_city ?? '')
}

export function fitFlags(job: FitInput): FitFlag[] {
  const c = CONSTRAINTS
  const flags: FitFlag[] = []
  if (job.liveness === 'dead') flags.push({ code: 'dead', level: 'block', message: 'Posting is closed' })
  if (isStaffing(job)) flags.push({ code: 'staffing', level: 'block', message: 'Staffing agency or job board, not the employer' })
  else if (new RegExp(c.agencyPattern, 'i').test((job.company ?? '').trim()))
    flags.push({ code: 'agency', level: 'warn', message: 'Agency: the role sells for their clients' })

  if (!job.category) {
    flags.push({ code: 'unclassified', level: 'block', message: 'Not classified yet' })
    return flags
  }
  const cat = categoryLevel(job)
  if (cat) flags.push({ code: 'category', ...cat })

  if (job.seniority && c.seniorityBlock.includes(job.seniority)) {
    flags.push({ code: 'seniority', level: 'block', message: `Seniority: ${job.seniority === 'director_plus' ? 'director or above' : job.seniority}` })
  } else if (job.category === 'sdr' && MANAGER_TITLE.test(job.title ?? '')) {
    flags.push({ code: 'seniority', level: 'block', message: 'SDR manager role' })
  } else if (job.category === 'sdr' && job.closing_required) {
    flags.push({ code: 'seniority', level: 'block', message: 'Asks for 2+ years of closing experience' })
  } else if (job.seniority && c.seniorityWarn.includes(job.seniority)) {
    flags.push({ code: 'seniority', level: 'warn', message: 'Mid-level role' })
  }

  const locs = (job.work_locations ?? []).map((l) => l.trim()).filter(Boolean)
  const countryOnly = locs.length === 0 || locs.every((l) => US.test(l) && !/,/.test(l))
  if (isHomeRole(job)) {
    // passes
  } else if (job.work_mode === 'remote' && (locs.length === 0 || locs.some((l) => US.test(l)))) {
    // remote within the US passes
  } else if (countryOnly) {
    flags.push({ code: 'location', level: 'info', message: 'Location unknown' })
  } else if (!locs.some((l) => US_PLACE.test(l))) {
    flags.push({ code: 'location', level: 'block', message: `Based outside the US: ${locs.join(' / ')}` })
  } else {
    flags.push({ code: 'location', level: 'warn', message: `Not ${c.homeLabel}: ${job.work_mode && job.work_mode !== 'unknown' ? `${job.work_mode} in ` : ''}${locs.join(' / ')}` })
  }

  if (job.start_requirement === 'immediate') {
    flags.push({ code: 'start', level: 'block', message: 'Needs an immediate start (you graduate March 2027)' })
  } else if (job.start_requirement === 'specific_date' && job.start_date && job.start_date < c.earliestStart) {
    flags.push({ code: 'start', level: 'block', message: `Start date ${job.start_date} is before March 2027` })
  }
  return flags
}

export const blocks = (flags: FitFlag[]) => flags.some((f) => f.level === 'block')

export interface Scored<J> {
  role: J
  flags: FitFlag[]
  home: boolean
  track: FitTrack
}

/**
 * A company passes when at least one role has no blocking flag. The primary role is the
 * best passing one (GTM Eng, then SDR, then RevOps; NYC first; then the sheet's tier).
 * `hold` (company_settings.hold_reason) blocks every role and beats an override.
 */
export function companyFit<J extends FitInput & { id: number; fit_tier: number | null }>(roles: J[], override = false, hold: string | null = null) {
  const scored: Scored<J>[] = roles
    .map((r) => ({ role: r, flags: fitFlags(r), home: isHomeRole(r), track: fitTrack(r.category) }))
    .sort(
      (a, b) =>
        Number(blocks(a.flags)) - Number(blocks(b.flags)) ||
        TRACK_RANK[a.track] - TRACK_RANK[b.track] ||
        Number(b.home) - Number(a.home) ||
        (a.role.fit_tier ?? 9) - (b.role.fit_tier ?? 9)
    )
  if (hold) for (const s of scored) s.flags = [{ code: 'hold', level: 'block', message: `Held: ${hold}` }, ...s.flags]
  const primary = scored[0] ?? null
  const passes = !!primary && !blocks(primary.flags)
  return {
    primary: primary?.role ?? null,
    flags: primary?.flags ?? [],
    passes,
    track: (primary?.track ?? 'blocked') as FitTrack,
    override: override && !hold,
    home: primary?.home ?? false,
    ranked: scored,
  }
}

/** Furthest-along status first; unknown values rank 0. */
const STATUS_RANK: Record<string, number> = { offer: 6, interviewing: 5, applied: 4, reached_out: 3, new: 2, rejected: 1, not_fit: 0 }
export const rollupStatus = (roles: { status: string }[]) =>
  roles.reduce((best, r) => ((STATUS_RANK[r.status] ?? 0) > (STATUS_RANK[best] ?? 0) ? r.status : best), roles[0]?.status ?? 'new')
