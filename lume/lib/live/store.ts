import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { DbError } from '@/lib/db/service'
import { buildLive, type RawLive } from '@/lib/live/build'
import { RINGS } from '@/lib/live/rings'
import type { LiveCap, LivePayload } from '@/lib/live/types'

/**
 * Everything the /live page shows, read in a handful of parallel queries and
 * built by `buildLive`. Read only. No emails, phone numbers or message bodies
 * are selected. Polled every ~20 s, so each query is bounded.
 */
const DAY = 86_400_000
const WINDOW = 7 * DAY
/** Lists and actions reach back further: a campaign pipeline moves in weeks, and the ring should show what it holds. */
const LONG = 30 * DAY
const CRON_REAL = 24 * 3_600_000

const iso = (t: number) => new Date(t).toISOString()

type Row = Record<string, unknown>

async function rows<T = Row>(label: string, q: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const res = await q
  if (res.error) throw new DbError(`live.${label}`, res.error as never)
  return (res.data ?? []) as T[]
}

/** The page still draws if one source fails: that source is empty and named in the log. */
async function safe<T>(label: string, run: () => Promise<T[]>): Promise<T[]> {
  try {
    return await run()
  } catch (err) {
    console.error(`[live] ${label} failed:`, err instanceof Error ? err.message : err)
    return []
  }
}

export async function loadLive(now: number = Date.now()): Promise<LivePayload> {
  const sb = createServiceClient()
  const since = now - WINDOW
  const sinceIso = iso(since)
  const monthStart = iso(Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), 1))
  const cronJobs = [...new Set(RINGS.flatMap((r) => r.jobs))]

  const [deals, dealActivities, accounts, people, posts, hiring, hiringRuns, drafts, facts, weekNotes, replyInbound, replyDrafts, replyThreads, jobs, companyRuns, actions, campaigns, repliedActivities, cron, settings, spendContent, spendHiring, spendReply, spendSignal] = await Promise.all([
    safe('deals', () => rows('deals', sb.from('crm_deals').select('id, company, name, stage, campaign_id, created_at, updated_at, pilot_start_date, pilot_checkin_10_done_at, pilot_checkin_25_done_at, referral_asked_at').or(`stage.in.(Conversation,Demo,Pilot,Paid,Won,"Not now"),updated_at.gte.${sinceIso}`).order('updated_at', { ascending: false }).limit(300))),
    safe('dealActivities', () => rows('dealActivities', sb.from('crm_activities').select('deal_id, payload, occurred_at').eq('kind', 'stage_changed').gte('occurred_at', sinceIso).order('occurred_at', { ascending: false }).limit(600))),
    safe('accounts', () => rows('accounts', sb.from('signal_accounts').select('account_key, domain, deal_id').not('deal_id', 'is', null).limit(500))),
    safe('people', () => rows('people', sb.from('signal_people').select('id, name, company_name, stage, skip_reason, alert_status, post_id, created_at, updated_at, decided_at').order('updated_at', { ascending: false }).limit(300))),
    safe('posts', () => rows('posts', sb.from('signal_posts').select('post_id, source, posted_at, first_seen_at, likes, comment_count, text_excerpt').order('first_seen_at', { ascending: false }).limit(60))),
    safe('hiring', () => rows('hiring', sb.from('signal_hiring').select('id, company_name, company_domain, role_title, stage, skip_reason, pm_fit, door_count, contact_name, draft_status, created_at, updated_at').order('updated_at', { ascending: false }).limit(300))),
    safe('hiringRuns', () => rows('hiringRuns', sb.from('signal_hiring_runs').select('id, status, started_at, inserted, items').gte('started_at', sinceIso).order('started_at', { ascending: false }).limit(200))),
    safe('drafts', () => rows('drafts', sb.from('content_drafts').select('id, status, created_at, decided_at, posted_at, reject_reason, run_date').order('created_at', { ascending: false }).limit(60))),
    safe('facts', () => rows('facts', sb.from('content_facts').select('id, kind, created_at, active').eq('active', true).order('created_at', { ascending: false }).limit(60))),
    safe('weekNotes', () => rows('weekNotes', sb.from('lume_week_notes').select('week_start, top_objection, updated_at').order('week_start', { ascending: false }).limit(8))),
    safe('replyInbound', () => rows('replyInbound', sb.from('reply_desk_inbound').select('id, status, label, person_name, company, received_at, updated_at, deal_id').gte('received_at', sinceIso).order('received_at', { ascending: false }).limit(200))),
    safe('replyDrafts', () => rows('replyDrafts', sb.from('reply_desk_drafts').select('id, inbound_id, deal_id, kind, status, created_at, decided_at').gte('created_at', sinceIso).order('id', { ascending: false }).limit(400))),
    safe('replyThreads', () => rows('replyThreads', sb.from('reply_desk_threads').select('deal_id, schedule, next_due_at, updated_at').not('schedule', 'is', null).limit(200))),
    safe('jobs', () => rows('jobs', sb.from('validation_jobs').select('id, display_name, filename, status, created_at, updated_at, total_rows, valid_count, invalid_count, enrich, enriched_rows, enrich_started, find_emails, emails_found, finder_status, instantly_pushed, instantly_status').gte('created_at', iso(now - LONG)).order('created_at', { ascending: false }).limit(100))),
    safe('companyRuns', () => rows('companyRuns', sb.from('company_check_runs').select('id, job_id, status, companies_total, spent_usd, max_usd, created_at, finished_at').gte('created_at', iso(now - LONG)).order('created_at', { ascending: false }).limit(100))),
    safe('actions', () => rows('actions', sb.from('pending_actions').select('id, kind, status, created_at, executed_at, decided_at').in('kind', ['update_sequence', 'push_to_instantly', 'launch_campaign', 'create_campaign']).gte('created_at', iso(now - LONG)).order('created_at', { ascending: false }).limit(200))),
    safe('campaigns', () => rows('campaigns', sb.from('lume_campaigns').select('status, family').limit(200))),
    safe('repliedActivities', () => rows('repliedActivities', sb.from('crm_activities').select('occurred_at').eq('kind', 'replied').gte('occurred_at', sinceIso).order('occurred_at', { ascending: false }).limit(300))),
    safe('cron', async () => {
      // The function returns newest runs first and PostgREST caps a page at 1000 rows: three pages cover the last day.
      const pages = await Promise.all([0, 1, 2].map((i) => sb.rpc('lume_live_cron_runs', { p_since: iso(now - CRON_REAL) }).range(i * 1000, i * 1000 + 999)))
      const all: Row[] = []
      for (const res of pages) {
        if (res.error) throw new DbError('live.cron', res.error as never)
        all.push(...((res.data ?? []) as Row[]))
      }
      return all.filter((r) => cronJobs.includes(String(r.jobname)))
    }),
    safe('settings', () => rows('settings', sb.from('lume_settings').select('key, value').in('key', ['content_config', 'hiring_signal_config', 'reply_desk_config', 'apify_monthly_cap_usd']))),
    safe('spendContent', () => rows('spendContent', sb.from('content_spend').select('usd').gte('created_at', monthStart).limit(5000))),
    safe('spendHiring', () => rows('spendHiring', sb.from('signal_hiring_spend').select('usd').neq('status', 'released').gte('created_at', monthStart).limit(5000))),
    safe('spendReply', () => rows('spendReply', sb.from('reply_desk_spend').select('usd').gte('created_at', monthStart).limit(5000))),
    safe('spendSignal', () => rows('spendSignal', sb.from('signal_spend').select('usd').neq('status', 'released').gte('created_at', monthStart).limit(5000))),
  ])

  const sum = (r: Row[]) => Math.round(r.reduce((a, x) => a + Number(x.usd ?? 0), 0) * 100) / 100
  const cfg = (key: string) => (settings.find((s) => s.key === key)?.value ?? {}) as Row
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  const lastCheck = (companyRuns as Row[])[0]
  const caps: Record<string, LiveCap> = {
    content: { label: 'Content drafts this month', spent: sum(spendContent), cap: num(cfg('content_config').monthly_cap_usd, 5) },
    hiring: { label: 'Hiring search this month', spent: sum(spendHiring), cap: num(cfg('hiring_signal_config').monthly_cap_usd, 40) },
    reply: { label: 'Reply drafts this month', spent: sum(spendReply), cap: num(cfg('reply_desk_config').monthly_cap_usd, 10) },
    signal: { label: 'Signal pulls this month', spent: sum(spendSignal), cap: num(settings.find((s) => s.key === 'apify_monthly_cap_usd')?.value, 29) },
    check: { label: 'Latest company check', spent: num(lastCheck?.spent_usd, 0), cap: num(lastCheck?.max_usd, 0) },
  }

  const raw: RawLive = {
    now,
    since,
    deals: deals as RawLive['deals'],
    dealActivities: (dealActivities as Row[]).map((a) => ({ deal_id: String(a.deal_id), to: typeof (a.payload as Row | null)?.to === 'string' ? String((a.payload as Row).to) : null, occurred_at: String(a.occurred_at) })),
    accounts: accounts as RawLive['accounts'],
    people: people as RawLive['people'],
    posts: posts as RawLive['posts'],
    hiring: (hiring as Row[]).map((h) => ({ ...(h as object), has_contact: !!h.contact_name })) as RawLive['hiring'],
    hiringRuns: hiringRuns as RawLive['hiringRuns'],
    drafts: drafts as RawLive['drafts'],
    facts: facts as RawLive['facts'],
    weekNotes: weekNotes as RawLive['weekNotes'],
    replyInbound: replyInbound as RawLive['replyInbound'],
    replyDrafts: replyDrafts as RawLive['replyDrafts'],
    replyThreads: replyThreads as RawLive['replyThreads'],
    jobs: (jobs as Row[]).map((j) => ({ ...(j as object), name: (j.display_name as string | null) ?? (j.filename as string | null) })) as RawLive['jobs'],
    companyRuns: companyRuns as RawLive['companyRuns'],
    actions: actions as RawLive['actions'],
    campaigns: campaigns as RawLive['campaigns'],
    repliedActivities: repliedActivities as RawLive['repliedActivities'],
    cron: (cron as Row[]).map((c) => ({ jobname: String(c.jobname), schedule: String(c.schedule), active: !!c.active, start_time: (c.start_time as string | null) ?? null, status: (c.status as string | null) ?? null })),
    caps,
  }
  return buildLive(raw)
}
