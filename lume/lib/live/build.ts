import { runsBetween, nextRun } from '@/lib/live/cron'
import { RINGS } from '@/lib/live/rings'
import type { LiveBridge, LiveCap, LiveEvent, LiveItem, LivePayload, LiveRing, PathStep, RingId, RingJob } from '@/lib/live/types'

/**
 * The raw records the page is built from (the store fetches them in a few
 * queries). Only the columns used here; no emails or phone numbers are read.
 */
export interface RawLive {
  now: number
  since: number
  deals: { id: string; company: string | null; name: string | null; stage: string; campaign_id: string; created_at: string; updated_at: string; pilot_start_date: string | null; pilot_checkin_10_done_at: string | null; pilot_checkin_25_done_at: string | null; referral_asked_at: string | null }[]
  dealActivities: { deal_id: string; to: string | null; occurred_at: string }[]
  accounts: { account_key: string; domain: string | null; deal_id: string | null }[]
  people: { id: number; name: string | null; company_name: string | null; stage: string; skip_reason: string | null; alert_status: string | null; post_id: string | null; created_at: string; updated_at: string; decided_at: string | null }[]
  posts: { post_id: string; source: string; posted_at: string | null; first_seen_at: string; likes: number | null; comment_count: number | null; text_excerpt: string | null }[]
  hiring: { id: number; company_name: string | null; company_domain: string | null; role_title: string | null; stage: string; skip_reason: string | null; pm_fit: string | null; door_count: number | null; has_contact: boolean; draft_status: string | null; created_at: string; updated_at: string }[]
  hiringRuns: { id: number; status: string; started_at: string; inserted: number | null; items: number | null }[]
  drafts: { id: number; status: string; created_at: string; decided_at: string | null; posted_at: string | null; reject_reason: string | null; run_date: string | null }[]
  facts: { id: number; kind: string; created_at: string; active: boolean }[]
  weekNotes: { week_start: string; top_objection: string | null; updated_at: string }[]
  replyInbound: { id: number; status: string; label: string | null; person_name: string | null; company: string | null; received_at: string; updated_at: string; deal_id: string | null }[]
  replyDrafts: { id: number; inbound_id: number | null; deal_id: string | null; kind: string; status: string; created_at: string; decided_at: string | null }[]
  replyThreads: { deal_id: string; schedule: string | null; next_due_at: string | null; updated_at: string }[]
  jobs: { id: string; name: string | null; status: string; created_at: string; updated_at: string; total_rows: number | null; valid_count: number | null; invalid_count: number | null; enrich: boolean | null; enriched_rows: number | null; enrich_started: string | null; find_emails: boolean | null; emails_found: number | null; finder_status: string | null; instantly_pushed: number | null; instantly_status: string | null }[]
  companyRuns: { id: string; job_id: string | null; status: string; companies_total: number | null; spent_usd: number | null; max_usd: number | null; created_at: string; finished_at: string | null }[]
  actions: { id: string; kind: string; status: string; created_at: string; executed_at: string | null; decided_at: string | null }[]
  campaigns: { status: string | null; family: string | null }[]
  repliedActivities: { occurred_at: string }[]
  cron: { jobname: string; schedule: string; active: boolean; start_time: string | null; status: string | null }[]
  /** Settings and spend, resolved by the store. */
  caps: Record<string, LiveCap>
}

const ms = (iso: string | null | undefined): number | null => {
  if (!iso) return null
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : null
}
const step = (node: string, at: number | null, drop?: string): PathStep | null => (at === null ? null : { node, at, ...(drop ? { drop } : {}) })
const compact = (steps: (PathStep | null)[]): PathStep[] => {
  const out = steps.filter((s): s is PathStep => s !== null).sort((a, b) => a.at - b.at)
  // Drop consecutive duplicates of the same node.
  return out.filter((s, i) => i === 0 || s.node !== out[i - 1].node || s.drop !== out[i - 1].drop)
}
const name = (...v: (string | null | undefined)[]) => v.find((x) => x && x.trim())?.trim() ?? 'Unnamed'

// ── Ring 1: Kaspen pipeline ───────────────────────────────────────────────
const STAGE_NODE: Record<string, string> = { Conversation: 'conversation', Demo: 'demo', Pilot: 'pilot', Paid: 'paid', Won: 'paid', 'Not now': 'referral' }

export function pipelineItems(raw: RawLive): LiveItem[] {
  const acts = new Map<string, { node: string; at: number }[]>()
  for (const a of raw.dealActivities) {
    const node = a.to ? STAGE_NODE[a.to] : undefined
    const at = ms(a.occurred_at)
    if (!node || at === null) continue
    ;(acts.get(a.deal_id) ?? acts.set(a.deal_id, []).get(a.deal_id)!).push({ node, at })
  }
  const items: LiveItem[] = []
  for (const d of raw.deals) {
    const current = STAGE_NODE[d.stage]
    const steps: (PathStep | null)[] = (acts.get(d.id) ?? []).map((a) => step(a.node, a.at))
    // The referral is asked once a deal is paid: it sits at "Referral or objection".
    if (d.referral_asked_at) steps.push(step('referral', ms(d.referral_asked_at)))
    // A deal with no recorded move yet still sits where its stage says, since it was last touched.
    if (current && !steps.some((s) => s && s.node === current)) steps.push(step(current, ms(d.updated_at)))
    const path = compact(steps)
    if (path.length) items.push({ id: `deal:${d.id}`, ring: 'pipeline', label: name(d.company, d.name), path })
  }
  return items
}

/** The two check-ins and the start as ticks on the Pilot → Paid arc: how many pilots have each. */
export function pilotTicks(raw: RawLive) {
  const d = raw.deals
  return {
    started: d.filter((x) => x.pilot_start_date).length,
    day10: d.filter((x) => x.pilot_checkin_10_done_at).length,
    day25: d.filter((x) => x.pilot_checkin_25_done_at).length,
  }
}

// ── Ring 3: Signal loop ───────────────────────────────────────────────────
/** Where a person sits for each stage the tick uses. */
const PERSON_NODE: Record<string, string> = { new: 'captured', triage: 'operator', verify: 'operator', crawl: 'operator', doors: 'doors', held: 'doors', contacts: 'email', draft: 'email', ready: 'card', alerted: 'card', error: 'email' }

/** Which step dropped a person, from the skip reason the tick stamps. */
const PERSON_DROP_NODE: Record<string, string> = {
  known_in_lume: 'captured',
  already_alerted: 'captured',
  exported: 'captured',
  cap_stopped: 'captured',
  triage_no: 'operator',
  not_pm: 'operator',
  not_decision_maker: 'operator',
  vendor: 'operator',
  no_website: 'operator',
  under_min_units: 'doors',
  unreachable: 'email',
}
export const DROP_LABEL: Record<string, string> = {
  known_in_lume: 'already known',
  already_alerted: 'already alerted',
  exported: 'already exported',
  cap_stopped: 'spend cap',
  triage_no: 'not a fit',
  not_pm: 'not a property manager',
  not_decision_maker: 'not the decision maker',
  vendor: 'a vendor',
  no_website: 'no website',
  under_min_units: 'under 500 doors',
  unreachable: 'no email found',
  check_failed: 'company check failed',
  duplicate_company: 'duplicate company',
  pm_unclear: 'unclear if a property manager',
  triage: 'not a fit',
}
export const dropLabel = (r: string) => DROP_LABEL[r] ?? r.replace(/_/g, ' ')

export function signalItems(raw: RawLive): LiveItem[] {
  const items: LiveItem[] = []
  for (const p of raw.people) {
    const created = ms(p.created_at)
    const updated = ms(p.updated_at) ?? created
    if (created === null) continue
    const label = name(p.name, p.company_name)
    const steps: (PathStep | null)[] = [step('captured', created)]
    if (p.stage === 'skipped') {
      const node = PERSON_DROP_NODE[p.skip_reason ?? ''] ?? 'operator'
      steps.push(step(node, node === 'captured' ? created : updated, p.skip_reason ?? 'skipped'))
    } else {
      const node = PERSON_NODE[p.stage] ?? 'captured'
      if (node !== 'captured') steps.push(step(node, updated))
    }
    items.push({ id: `person:${p.id}`, ring: 'signal', label, path: compact(steps) })
  }
  // A person dropped at "Person captured" never moved on: keep the drop on that node.
  for (const it of items) {
    const last = it.path[it.path.length - 1]
    if (last.drop && last.node === 'captured') it.path = [last]
  }
  // Posts seen sit at the first node.
  for (const post of raw.posts) {
    const at = ms(post.first_seen_at)
    if (at !== null) items.push({ id: `post:${post.post_id}`, ring: 'signal', label: name(post.text_excerpt?.slice(0, 40), 'A post'), path: [{ node: 'seen', at }] })
  }
  return items
}

// ── Ring 4: Hiring loop ───────────────────────────────────────────────────
export function hiringItems(raw: RawLive): LiveItem[] {
  const items: LiveItem[] = []
  for (const h of raw.hiring) {
    const created = ms(h.created_at)
    const updated = ms(h.updated_at) ?? created
    if (created === null) continue
    const label = name(h.company_name, h.company_domain, h.role_title)
    const steps: (PathStep | null)[] = [step('parsed', created)]
    if (h.skip_reason) {
      // Every drop here happens at the company check (not a PM, unclear, duplicate, check failed).
      steps.push(step('company', updated, h.skip_reason))
    } else {
      let node = 'parsed'
      if (h.pm_fit) node = 'company'
      if (h.door_count !== null) node = 'doors'
      if (h.has_contact) node = 'contact'
      if (h.draft_status) node = 'draft'
      if (node !== 'parsed') steps.push(step(node, updated))
    }
    items.push({ id: `hiring:${h.id}`, ring: 'hiring', label, path: compact(steps) })
  }
  // A job-search run is an item at the first node: the run that found the postings.
  for (const r of raw.hiringRuns) {
    const at = ms(r.started_at)
    if (at !== null && (r.inserted ?? 0) > 0) items.push({ id: `hrun:${r.id}`, ring: 'hiring', label: `Search run · ${r.inserted} new`, path: [{ node: 'search', at }] })
  }
  return items
}

// ── Ring 2: Content loop ──────────────────────────────────────────────────
export function contentItems(raw: RawLive): LiveItem[] {
  const items: LiveItem[] = []
  for (const n of raw.weekNotes) {
    const at = ms(n.updated_at)
    if (at !== null && n.top_objection) items.push({ id: `objection:${n.week_start}`, ring: 'content', label: `Objection · week of ${n.week_start}`, path: [{ node: 'objection', at }] })
  }
  for (const f of raw.facts) {
    const at = ms(f.created_at)
    if (at !== null && f.active) items.push({ id: `fact:${f.id}`, ring: 'content', label: `Fact · ${f.kind}`, path: [{ node: 'facts', at }] })
  }
  for (const d of raw.drafts) {
    const created = ms(d.created_at)
    if (created === null) continue
    const steps: (PathStep | null)[] = [step('draft', created)]
    const label = `Draft · ${d.run_date ?? ''}`.trim()
    if (d.status === 'posted' || d.posted_at) steps.push(step('posted', ms(d.posted_at) ?? ms(d.decided_at) ?? created))
    else if (d.status === 'rejected' || d.status === 'superseded' || d.status === 'skipped') steps.push(step('draft', ms(d.decided_at) ?? created, d.reject_reason ?? d.status))
    items.push({ id: `draft:${d.id}`, ring: 'content', label, path: compact(steps) })
  }
  // Frank's own posts, with their reactions, sit at Engagement once anyone has reacted.
  for (const p of raw.posts) {
    if (p.source !== 'frank') continue
    const at = ms(p.first_seen_at)
    if (at !== null && ((p.likes ?? 0) > 0 || (p.comment_count ?? 0) > 0)) items.push({ id: `engage:${p.post_id}`, ring: 'content', label: `Post · ${p.likes ?? 0} likes · ${p.comment_count ?? 0} comments`, path: [{ node: 'engagement', at }] })
  }
  return items
}

// ── Ring 5: Reply loop ────────────────────────────────────────────────────
export function replyItems(raw: RawLive): LiveItem[] {
  const draftsByInbound = new Map<number, RawLive['replyDrafts']>()
  for (const d of raw.replyDrafts) if (d.inbound_id !== null) (draftsByInbound.get(d.inbound_id) ?? draftsByInbound.set(d.inbound_id, []).get(d.inbound_id)!).push(d)
  const threads = new Map(raw.replyThreads.map((t) => [t.deal_id, t]))
  return raw.replyInbound.flatMap((r): LiveItem[] => {
    const received = ms(r.received_at)
    if (received === null) return []
    const steps: (PathStep | null)[] = [step('in', received)]
    const updated = ms(r.updated_at) ?? received
    if (r.status === 'extracted' && r.label) steps.push(step('labelled', updated, r.label === 'not_interested' ? 'not_interested' : undefined))
    const ds = (draftsByInbound.get(r.id) ?? []).sort((a, b) => a.id - b.id)
    for (const d of ds) {
      const at = ms(d.created_at)
      steps.push(step('draft', at))
      if (d.status === 'sent') steps.push(step('sent', ms(d.decided_at) ?? at))
    }
    if (r.deal_id && threads.get(r.deal_id)?.schedule) steps.push(step('followup', ms(threads.get(r.deal_id)!.updated_at)))
    return [{ id: `reply:${r.id}`, ring: 'reply' as const, label: name(r.person_name, r.company), path: compact(steps) }]
  })
}

// ── Ring 6: Outbound email loop ───────────────────────────────────────────
const ACTION_LABEL: Record<string, string> = { update_sequence: 'Sequence update', push_to_instantly: 'Push to Instantly', launch_campaign: 'Campaign launch', create_campaign: 'New campaign' }

export function outboundItems(raw: RawLive): LiveItem[] {
  const checks = new Map<string, RawLive['companyRuns'][number]>()
  for (const c of raw.companyRuns) if (c.job_id) checks.set(c.job_id, c)
  const items: LiveItem[] = []
  for (const j of raw.jobs) {
    const created = ms(j.created_at)
    if (created === null) continue
    const updated = ms(j.updated_at) ?? created
    const label = name(j.name)
    const steps: (PathStep | null)[] = [step('source', created)]
    if (j.status === 'cancelled') {
      steps.push(step('source', updated, 'cancelled'))
    } else {
      const check = checks.get(j.id)
      if (check) steps.push(step('verify', ms(check.created_at) ?? updated))
      if ((j.enrich && (j.enriched_rows ?? 0) > 0) || j.enrich_started) steps.push(step('enrich', ms(j.enrich_started) ?? updated))
      if ((j.emails_found ?? 0) > 0 || (j.find_emails && j.finder_status)) steps.push(step('finder', updated))
      if ((j.instantly_pushed ?? 0) > 0 || j.instantly_status === 'pushed') steps.push(step('sequencer', updated))
      if ((j.invalid_count ?? 0) > 0 && (j.valid_count ?? 0) === 0 && j.status === 'completed') steps.push(step('verify', updated, 'invalid_emails'))
    }
    items.push({ id: `job:${j.id}`, ring: 'outbound', label, path: compact(steps) })
  }
  // Sequence writing and pushing are actions, not list rows: each one is an item at its own node.
  for (const a of raw.actions) {
    const at = ms(a.executed_at) ?? ms(a.decided_at) ?? ms(a.created_at)
    if (at === null) continue
    const label = ACTION_LABEL[a.kind] ?? a.kind
    if (a.kind === 'update_sequence') {
      const steps: (PathStep | null)[] = [step('copy', ms(a.created_at))]
      if (a.status === 'rejected' || a.status === 'expired') steps.push(step('copy', at, a.status === 'rejected' ? 'rejected' : 'expired'))
      items.push({ id: `action:${a.id}`, ring: 'outbound', label, path: compact(steps) })
    } else if (a.kind === 'push_to_instantly' || a.kind === 'launch_campaign' || a.kind === 'create_campaign') {
      const steps: (PathStep | null)[] = [step('sequencer', ms(a.created_at))]
      if (a.status === 'rejected' || a.status === 'expired') steps.push(step('sequencer', at, a.status))
      items.push({ id: `action:${a.id}`, ring: 'outbound', label, path: compact(steps) })
    }
  }
  return items
}

// ── Cron: pulses, countdowns ──────────────────────────────────────────────
function ringJobs(ringId: RingId, raw: RawLive): { jobs: RingJob[]; pulses: number[] } {
  const def = RINGS.find((r) => r.id === ringId)!
  const jobs: RingJob[] = []
  const pulses: number[] = []
  const realFrom = new Map<string, number>()
  for (const name of def.jobs) {
    const rows = raw.cron.filter((c) => c.jobname === name)
    const schedule = rows[0]?.schedule
    if (!schedule) continue
    const real = rows.map((r) => ms(r.start_time)).filter((t): t is number => t !== null)
    const last = real.length ? Math.max(...real) : null
    jobs.push({ name, schedule, active: rows[0].active, last, next: nextRun(schedule, raw.now) })
    for (const t of real) pulses.push(t)
    realFrom.set(name, real.length ? Math.min(...real) : raw.now)
    // Before cron history reaches back, the schedule says when it would have run.
    for (const t of runsBetween(schedule, raw.since, (realFrom.get(name) ?? raw.now) - 1)) pulses.push(t)
  }
  pulses.sort((a, b) => a - b)
  return { jobs, pulses }
}

// ── Bridges ───────────────────────────────────────────────────────────────
export function buildBridges(raw: RawLive, rings: Record<RingId, LiveItem[]>): LiveBridge[] {
  const domainOf = new Map(raw.accounts.filter((a) => a.deal_id).map((a) => [a.deal_id!, (a.domain ?? '').toLowerCase()]))
  const hiringDomains = new Set(raw.hiring.map((h) => (h.company_domain ?? '').toLowerCase()).filter(Boolean))
  const signalDomains = new Set(raw.accounts.filter((a) => a.account_key.startsWith('d:')).map((a) => a.domain?.toLowerCase()).filter(Boolean) as string[])
  const dealStarts = raw.deals.filter((d) => d.campaign_id === 'signals').map((d) => ({ id: d.id, at: ms(d.created_at) })).filter((d): d is { id: string; at: number } => d.at !== null)
  const viaHiring = dealStarts.filter((d) => hiringDomains.has(domainOf.get(d.id) ?? '')).map((d) => d.at)
  const viaSignal = dealStarts.filter((d) => !hiringDomains.has(domainOf.get(d.id) ?? '') && signalDomains.has(domainOf.get(d.id) ?? '')).map((d) => d.at)
  const at = (f: (i: LiveItem) => PathStep | undefined, ring: RingId) => rings[ring].map(f).filter((s): s is PathStep => !!s).map((s) => s.at)
  return [
    { id: 'engagement-seen', label: 'Reactions on a post become people to look at', from: { ring: 'content', node: 'engagement' }, to: { ring: 'signal', node: 'seen' }, crossings: at((i) => i.path.find((s) => s.node === 'captured'), 'signal') },
    { id: 'referral-objection', label: 'What we hear at the end becomes the next post', from: { ring: 'pipeline', node: 'referral' }, to: { ring: 'content', node: 'objection' }, crossings: at((i) => i.path.find((s) => s.node === 'referral'), 'pipeline') },
    { id: 'card-conversation', label: 'A card that became a deal', from: { ring: 'signal', node: 'card' }, to: { ring: 'pipeline', node: 'conversation' }, crossings: viaSignal },
    { id: 'draft-conversation', label: 'A hiring draft that became a deal', from: { ring: 'hiring', node: 'draft' }, to: { ring: 'pipeline', node: 'conversation' }, crossings: viaHiring },
    { id: 'booked-demo', label: 'A booked reply becomes a demo', from: { ring: 'reply', node: 'followup' }, to: { ring: 'pipeline', node: 'demo' }, crossings: raw.replyDrafts.filter((d) => d.status === 'booked').map((d) => ms(d.decided_at) ?? ms(d.created_at)).filter((t): t is number => t !== null) },
    { id: 'sequencer-reply', label: 'A reply to a sent sequence', from: { ring: 'outbound', node: 'sequencer' }, to: { ring: 'reply', node: 'in' }, crossings: raw.repliedActivities.map((a) => ms(a.occurred_at)).filter((t): t is number => t !== null) },
    { id: 'sequencer-source', label: 'What worked shapes the next list', from: { ring: 'outbound', node: 'sequencer' }, to: { ring: 'outbound', node: 'source' }, crossings: at((i) => i.path.find((s) => s.node === 'source'), 'outbound') },
  ]
}

// ── Events (the feed) ─────────────────────────────────────────────────────
export function buildEvents(rings: LiveRing[]): LiveEvent[] {
  const events: LiveEvent[] = []
  for (const r of rings) {
    const defs = new Map(r.nodes.map((n) => [n.id, n]))
    for (const it of r.items) {
      for (const s of it.path) {
        const n = defs.get(s.node)
        if (!n) continue
        events.push({ at: s.at, ring: r.id, node: s.node, text: s.drop ? `${it.label} dropped at ${n.label}: ${dropLabel(s.drop)}` : `${it.label} reached ${n.label}` })
      }
    }
  }
  return events.sort((a, b) => b.at - a.at).slice(0, 600)
}

const PAUSED_REASON = 'Email campaigns are paused'

export function buildLive(raw: RawLive): LivePayload {
  const items: Record<RingId, LiveItem[]> = {
    pipeline: pipelineItems(raw),
    content: contentItems(raw),
    signal: signalItems(raw),
    hiring: hiringItems(raw),
    reply: replyItems(raw),
    outbound: outboundItems(raw),
  }
  const hasActiveCampaign = raw.campaigns.some((c) => c.status === 'active')
  const rings: LiveRing[] = RINGS.map((def) => {
    const { jobs, pulses } = ringJobs(def.id, raw)
    const has = new Set(items[def.id].flatMap((i) => i.path.map((s) => s.node)))
    return {
      id: def.id,
      label: def.label,
      accent: def.accent,
      nodes: def.nodes,
      items: items[def.id],
      pulses,
      jobs,
      paused: def.id === 'outbound' && !hasActiveCampaign ? PAUSED_REASON : undefined,
      empty: def.nodes.filter((n) => !has.has(n.id)).map((n) => n.id),
    }
  })
  return { now: raw.now, since: raw.since, rings, bridges: buildBridges(raw, items), events: buildEvents(rings), caps: raw.caps, pilot: pilotTicks(raw) }
}
