import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { PROGRESS_METRICS, type ProgressMetric, type ProgressStat, type SummaryResponse } from './contract'
import { fetchAll, type Dataset } from './load'
import { tierOf, type FitTrack } from './rules'
import { buildSeries } from './series'
import { trackerError } from './waking'

const TIERS: FitTrack[] = ['gtm_eng', 'sdr', 'revops']
const usd = (n: number) => Math.round(n * 100) / 100

/** Counts that need the people's note text (never loaded): drafted and exported. */
export async function countNotes(db: SupabaseClient): Promise<{ drafted: number; exported: number }> {
  const [d, e] = await Promise.all([
    db.from('people').select('id', { count: 'exact', head: true }).not('draft', 'is', null),
    db.from('people').select('id', { count: 'exact', head: true }).eq('outreach_status', 'exported'),
  ])
  if (d.error || e.error) throw trackerError('note counts', d.error ? d : e)
  return { drafted: d.count ?? 0, exported: e.count ?? 0 }
}

/** Exa spend: every people-search run's cost, for companies still in the tracker (as its page sums it). */
export async function exaSpend(db: SupabaseClient, companyKeys: Set<string>): Promise<number> {
  const runs = await fetchAll<{ company_key: string; cost_usd: number | string | null }>(db, 'people_runs', 'id, company_key, cost_usd')
  return runs.reduce((n, r) => (companyKeys.has(r.company_key) ? n + (Number(r.cost_usd) || 0) : n), 0)
}

export function buildSummary(data: Dataset, extra: { drafted: number; exported: number; exa: number }, now: Date = new Date()): SummaryResponse {
  const { companies, jobs, people } = data
  const approvedIn = (t: FitTrack) => companies.filter((c) => c.track === t).reduce((n, c) => n + c.people.filter((p) => p.outreach_status === 'approved').length, 0)
  const ready = TIERS.map(approvedIn)
  const contacted = people.filter((p) => p.outreach_status === 'sent' || p.outreach_status === 'replied')
  const replied = people.filter((p) => p.outreach_status === 'replied').length
  const withStatus = (...s: string[]) => jobs.filter((j) => s.includes(j.status))
  const applied = withStatus('applied')
  const interviewing = withStatus('interviewing', 'offer')
  const offers = withStatus('offer').length

  // Series come only from timestamps the tracker keeps:
  //  - contacted: people.last_contacted_at (set when a note goes to sent/replied)
  //  - applied / interviewing: jobs.status_changed_at of roles currently in that status
  //    (the tracker keeps no status log, so a role that moved on is no longer counted)
  //  - roles_added: jobs.created_at
  // ready_to_send and replied have no timestamp of their own (no approved_at, and
  // last_contacted_at is the first send, not the reply), so their series stay empty.
  const stats: Record<ProgressMetric, Omit<ProgressStat, 'metric'>> = {
    ready_to_send: { value: ready.reduce((a, b) => a + b, 0), detail: TIERS.map((t, i) => `T${tierOf(t)} ${ready[i]}`).join(' · '), series: [] },
    contacted: { value: contacted.length, detail: `${extra.drafted} drafted · ${extra.exported} exported`, series: buildSeries(contacted.map((p) => p.last_contacted_at), now) },
    replied: { value: replied, detail: null, series: [] },
    applied: { value: applied.length, detail: null, series: buildSeries(applied.map((j) => j.status_changed_at), now) },
    interviewing: { value: interviewing.length, detail: `${offers} offer`, series: buildSeries(interviewing.map((j) => j.status_changed_at), now) },
    roles_added: { value: jobs.length, detail: `${jobs.filter((j) => j.section === 'referrals').length} in referrals`, series: buildSeries(jobs.map((j) => j.created_at), now) },
  }

  const claude = companies.reduce((n, c) => n + c.claudeSpend, 0)
  let latest: string | null = null
  for (const r of [...jobs, ...people]) if (r.updated_at && (!latest || r.updated_at > latest)) latest = r.updated_at
  return {
    stats: PROGRESS_METRICS.map((metric) => ({ metric, ...stats[metric] })),
    spend: { total: usd(extra.exa + claude), parts: [{ label: 'Exa', usd: usd(extra.exa) }, { label: 'Claude', usd: usd(claude) }] },
    updatedAt: latest ? new Date(latest).toISOString() : null,
  }
}
