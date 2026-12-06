import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildCompanies, type Company, type TrackerJob, type TrackerPerson } from './model'

/** Columns read from the tracker's `jobs`; JSON paths are PostgREST aliases. No `raw`, no description text. */
const JOB_COLUMNS =
  'id, company_key, company, title, link, fit_tier, status, company_website, company_linkedin, company_employees, company_size, posted_at, liveness, category, category_confidence, seniority, work_mode, work_locations, start_requirement, start_date, company_city:raw->>companyCity, industries:raw->>industries, closing_required, section, location, notes, classify_cost:classification->>cost, classify_reason:classification->>reason, classify_title_only:classification->>title_only, classify_method:classification->>method, created_at, status_changed_at, updated_at'

/** Never selects email, email_*, followup, phone or raw. */
const PERSON_COLUMNS = 'id, company_key, full_name, title, linkedin_url, branch, rank, is_ucla, in_blockchain_ucla, outreach_status, last_contacted_at, draft_cost_usd, updated_at'

const PAGE = 1000

/** Every row of a table in id order: one counted first page, the rest in parallel. */
export async function fetchAll<T>(db: SupabaseClient, table: string, columns: string): Promise<T[]> {
  const first = await db.from(table).select(columns, { count: 'exact' }).order('id').range(0, PAGE - 1)
  if (first.error) throw new Error(`jobhunt ${table}: ${first.error.message}`)
  const rows = (first.data ?? []) as T[]
  const total = first.count ?? rows.length
  if (total <= PAGE) return rows
  const pages = await Promise.all(
    Array.from({ length: Math.ceil((total - PAGE) / PAGE) }, (_, i) =>
      db.from(table).select(columns).order('id').range(PAGE * (i + 1), PAGE * (i + 2) - 1)
    )
  )
  for (const p of pages) {
    if (p.error) throw new Error(`jobhunt ${table}: ${p.error.message}`)
    rows.push(...((p.data ?? []) as T[]))
  }
  return rows
}

export interface Dataset {
  companies: Company[]
  jobs: TrackerJob[]
  people: TrackerPerson[]
}

/** Four queries (jobs, people, settings) however many filter clicks. */
async function loadFresh(db: SupabaseClient): Promise<Dataset> {
  const [jobs, people, settings] = await Promise.all([
    fetchAll<TrackerJob>(db, 'jobs', JOB_COLUMNS),
    fetchAll<TrackerPerson>(db, 'people', PERSON_COLUMNS),
    db.from('company_settings').select('company_key, fit_override, hold_reason'),
  ])
  if (settings.error) throw new Error(`jobhunt company_settings: ${settings.error.message}`)
  const rows = (settings.data ?? []) as { company_key: string; fit_override: boolean | null; hold_reason: string | null }[]
  const companies = buildCompanies(
    jobs,
    people,
    new Set(rows.filter((s) => s.fit_override).map((s) => s.company_key)),
    new Map(rows.filter((s) => s.hold_reason).map((s) => [s.company_key, s.hold_reason!]))
  )
  return { companies, jobs, people }
}

const TTL_MS = 10_000
let cache: { at: number; db: SupabaseClient; data: Promise<Dataset> } | null = null

/** The tracker's dataset, shared for 10 seconds per server instance so a run of filter clicks costs one load. */
export function loadDataset(db: SupabaseClient, now = Date.now()): Promise<Dataset> {
  if (cache && cache.db === db && now - cache.at < TTL_MS) return cache.data
  const data = loadFresh(db)
  cache = { at: now, db, data }
  data.catch(() => {
    if (cache?.data === data) cache = null
  })
  return data
}

/** Drop the shared dataset (after a status change, and in tests). */
export function invalidateDataset() {
  cache = null
}
