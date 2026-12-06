import type { CategoryBasis, CompanyDetail, JobTier, Liveness, PersonRow, RoleRow } from './contract'
import { contractStatus } from './status-map'
import { blocks, fitTrack, tierOf, type FitFlag, type FitTrack } from './rules'
import { CATEGORY_LABEL } from './rules'
import type { Company, TrackerJob, TrackerPerson } from './model'

const TRACK_LABEL: Record<FitTrack, string> = { gtm_eng: 'GTM Eng', sdr: 'SDR/BDR', revops: 'RevOps', blocked: '' }

const clean = (s: string | null | undefined) => (s && s.trim() ? s : null)

const live = (l: string | null): Liveness => (l === 'live' ? 'live' : l === 'dead' ? 'not_live' : 'unchecked')

function basis(j: TrackerJob): CategoryBasis {
  if (!j.category || j.category_confidence === 'low') return 'uncertain'
  if (j.classify_title_only === 'true' || j.classify_method === 'title_guess') return 'title_only'
  return 'posting'
}

const flagText = (flags: FitFlag[]) => flags.filter((f) => f.level !== 'info').map((f) => f.message)

function roleRow(c: Company, j: TrackerJob, tierTrack: FitTrack, flags: FitFlag[], level: 'passes' | 'blocked'): RoleRow {
  const tier = tierTrack === 'blocked' ? null : (tierOf(tierTrack) as JobTier)
  return {
    id: String(j.id),
    company: { key: c.key, name: c.name, website: clean(c.website), linkedin: clean(c.linkedin), referral: c.sections.includes('referrals'), size: c.band },
    role: { title: j.title?.trim() || 'Untitled role', url: clean(j.link), summary: clean(j.classify_reason) },
    category: {
      tier,
      label: tier ? TRACK_LABEL[tierTrack] : j.category ? (CATEGORY_LABEL[j.category] ?? j.category) : 'Unclassified',
      basis: basis(j),
    },
    status: contractStatus(j.status),
    postedAt: j.posted_at ? j.posted_at.slice(0, 10) : null,
    live: live(j.liveness),
    location: clean(j.location),
    fit: { level, flags: flagText(flags) },
    peopleCount: c.people.length,
  }
}

/**
 * One row per company, like the tracker's table: the company's primary role, in the
 * company's tier. `fit.level` is `passes` when the company passes (or the owner overrode
 * it) and `blocked` otherwise; the tracker's "flagged" filter is exactly the blocked rows.
 */
export function companyRow(c: Company): RoleRow {
  const passing = c.passes || c.override
  return roleRow(c, c.primary, c.track, c.flags, passing ? 'passes' : 'blocked')
}

/** Every role of a company, each judged on its own flags. */
export function companyRoles(c: Company): RoleRow[] {
  return c.roles.map((j) => {
    const flags = c.roleFlags.get(j.id) ?? []
    const ok = !blocks(flags) || c.override
    return roleRow(c, j, ok ? (c.roleTracks.get(j.id) ?? fitTrack(j.category)) : 'blocked', flags, ok ? 'passes' : 'blocked')
  })
}

const BRANCH_RELATION: Record<string, string> = {
  blockchain_ucla: 'Blockchain @ UCLA alum',
  alumni: 'UCLA alum',
  recruiting: 'Recruiter',
  gtm_leadership: 'Sales leader',
  executive: 'Founder / executive',
  poster: 'Job poster',
  other: 'Other',
}
const BRANCH_ORDER = ['blockchain_ucla', 'alumni', 'recruiting', 'gtm_leadership', 'executive', 'poster', 'other']

type NoteStatus = NonNullable<PersonRow['note']>['status']
function noteStatus(s: string): NoteStatus {
  if (s === 'drafted' || s === 'approved' || s === 'exported' || s === 'sent') return s
  if (s === 'replied' || s === 'no_reply') return 'sent'
  return null
}

/** A person with only the fields the page may show: no email, no phone, no follow-up text. */
export interface PersonWithDraft extends TrackerPerson {
  draft: string | null
}

export function personRow(p: PersonWithDraft): PersonRow {
  return {
    id: String(p.id),
    name: p.full_name,
    title: clean(p.title),
    linkedin: clean(p.linkedin_url),
    relation: p.is_ucla && p.branch !== 'blockchain_ucla' && p.branch !== 'alumni' ? `${BRANCH_RELATION[p.branch] ?? 'Other'} · UCLA` : (BRANCH_RELATION[p.branch] ?? null),
    note: p.draft ? { text: p.draft, status: noteStatus(p.outreach_status) } : null,
    status: p.outreach_status,
  }
}

export function sortPeople<T extends TrackerPerson>(people: T[]): T[] {
  return [...people].sort((a, b) => BRANCH_ORDER.indexOf(a.branch) - BRANCH_ORDER.indexOf(b.branch) || (a.rank ?? 99) - (b.rank ?? 99))
}

/** Role notes the owner typed, joined (the tracker keeps notes per role, none per company). */
export function companyNotes(c: Company): string | null {
  const withNotes = c.roles.filter((r) => r.notes && r.notes.trim())
  if (!withNotes.length) return null
  if (withNotes.length === 1 && c.roles.length === 1) return withNotes[0].notes!.trim()
  return withNotes.map((r) => `${r.title?.trim() || 'Role'}: ${r.notes!.trim()}`).join('\n\n')
}

export function companyDetail(c: Company, people: PersonWithDraft[]): CompanyDetail {
  return { key: c.key, name: c.name, roles: companyRoles(c), people: sortPeople(people).map(personRow), notes: companyNotes(c) }
}
