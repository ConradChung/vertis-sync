import { describe, expect, it } from 'vitest'
import { buildLive, contentItems, dropLabel, hiringItems, outboundItems, pipelineItems, replyItems, signalItems, type RawLive } from '@/lib/live/build'

const NOW = Date.parse('2026-12-02T12:00:00Z')
const at = (h: number) => new Date(NOW - h * 3_600_000).toISOString()

const raw = (over: Partial<RawLive> = {}): RawLive => ({
  now: NOW,
  since: NOW - 7 * 86_400_000,
  deals: [],
  dealActivities: [],
  accounts: [],
  people: [],
  posts: [],
  hiring: [],
  hiringRuns: [],
  drafts: [],
  facts: [],
  weekNotes: [],
  replyInbound: [],
  replyDrafts: [],
  replyThreads: [],
  jobs: [],
  companyRuns: [],
  actions: [],
  campaigns: [],
  repliedActivities: [],
  cron: [],
  caps: {},
  ...over,
})

const deal = (id: string, stage: string, over: object = {}) => ({ id, company: 'Acme PM', name: null, stage, campaign_id: 'signals', created_at: at(48), updated_at: at(2), pilot_start_date: null, pilot_checkin_10_done_at: null, pilot_checkin_25_done_at: null, referral_asked_at: null, ...over })
const person = (id: number, stage: string, over: object = {}) => ({ id, name: 'Ada', company_name: 'Acme', stage, skip_reason: null, alert_status: null, post_id: 'p1', created_at: at(30), updated_at: at(3), decided_at: null, ...over })
const nodes = (items: { path: { node: string; drop?: string }[] }[]) => items.map((i) => i.path.map((s) => s.node + (s.drop ? '!' + s.drop : '')))

describe('ring 1: pipeline deals map to nodes by stage and the recorded moves', () => {
  it('a deal sits at the node its stage names, with the path its stage changes recorded', () => {
    const items = pipelineItems(raw({
      deals: [deal('d1', 'Demo'), deal('d2', 'Paid', { referral_asked_at: at(1) }), deal('d3', 'Contacted')],
      dealActivities: [
        { deal_id: 'd1', to: 'Conversation', occurred_at: at(40) },
        { deal_id: 'd1', to: 'Demo', occurred_at: at(10) },
        { deal_id: 'd2', to: 'Paid', occurred_at: at(5) },
      ],
    }))
    expect(nodes(items)).toEqual([['conversation', 'demo'], ['paid', 'referral']])
    expect(items.map((i) => i.id)).toEqual(['deal:d1', 'deal:d2'])
  })

  it('Not now is the objection side of "Referral or objection"; Won counts as Paid; Contacted is not on the ring', () => {
    const items = pipelineItems(raw({ deals: [deal('a', 'Not now'), deal('b', 'Won'), deal('c', 'Contacted')] }))
    expect(items.map((i) => i.path[i.path.length - 1].node)).toEqual(['referral', 'paid'])
  })
})

describe('ring 3: signal people move through the tick stages; drops stay at the node that dropped them', () => {
  it('maps every stage to its node', () => {
    const stages = ['new', 'triage', 'verify', 'crawl', 'doors', 'held', 'contacts', 'draft', 'ready', 'alerted']
    const items = signalItems(raw({ people: stages.map((s, i) => person(i + 1, s)) }))
    expect(items.map((i) => i.path[i.path.length - 1].node)).toEqual(['captured', 'operator', 'operator', 'operator', 'doors', 'doors', 'email', 'email', 'card', 'card'])
  })

  it('a skipped person is dropped at the node its skip reason belongs to, with the reason kept', () => {
    const items = signalItems(raw({
      people: [
        person(1, 'skipped', { skip_reason: 'triage_no' }),
        person(2, 'skipped', { skip_reason: 'known_in_lume' }),
        person(3, 'skipped', { skip_reason: 'under_min_units' }),
        person(4, 'skipped', { skip_reason: 'unreachable' }),
      ],
    }))
    expect(items.map((i) => i.path[i.path.length - 1])).toEqual([
      expect.objectContaining({ node: 'operator', drop: 'triage_no' }),
      expect.objectContaining({ node: 'captured', drop: 'known_in_lume' }),
      expect.objectContaining({ node: 'doors', drop: 'under_min_units' }),
      expect.objectContaining({ node: 'email', drop: 'unreachable' }),
    ])
    // A person dropped on arrival never moved on.
    expect(items[1].path).toHaveLength(1)
  })

  it('posts seen sit at the first node', () => {
    const items = signalItems(raw({ posts: [{ post_id: 'p1', source: 'frank', posted_at: at(80), first_seen_at: at(79), likes: 5, comment_count: 0, text_excerpt: 'Multifamily owners' }] }))
    expect(nodes(items)).toEqual([['seen']])
  })

  it('names the reasons plainly', () => {
    expect(dropLabel('triage_no')).toBe('not a fit')
    expect(dropLabel('under_min_units')).toBe('under 500 doors')
    expect(dropLabel('something_new')).toBe('something new')
  })
})

describe('ring 4: hiring rows advance by what the row has; drops happen at the company check', () => {
  const row = (id: number, over: object = {}) => ({ id, company_name: 'Harbor PM', company_domain: 'harbor.example', role_title: 'Ops Manager', stage: 'done', skip_reason: null, pm_fit: null, door_count: null, has_contact: false, draft_status: null, created_at: at(30), updated_at: at(3), ...over })
  it('goes parsed → company → doors → contact → draft as the row gains fields', () => {
    const items = hiringItems(raw({ hiring: [row(1), row(2, { pm_fit: 'fit' }), row(3, { pm_fit: 'fit', door_count: 900 }), row(4, { pm_fit: 'fit', door_count: 900, has_contact: true }), row(5, { pm_fit: 'fit', door_count: 900, has_contact: true, draft_status: 'ready' })] }))
    expect(items.map((i) => i.path[i.path.length - 1].node)).toEqual(['parsed', 'company', 'doors', 'contact', 'draft'])
  })

  it('a skipped row is dropped at Company check with its reason', () => {
    const items = hiringItems(raw({ hiring: [row(1, { skip_reason: 'not_pm' }), row(2, { skip_reason: 'check_failed' })] }))
    expect(nodes(items)).toEqual([['parsed', 'company!not_pm'], ['parsed', 'company!check_failed']])
  })

  it('a search run that inserted rows is an item at Job search', () => {
    const items = hiringItems(raw({ hiringRuns: [{ id: 9, status: 'read', started_at: at(5), inserted: 4, items: 20 }, { id: 10, status: 'read', started_at: at(4), inserted: 0, items: 3 }] }))
    expect(items).toHaveLength(1)
    expect(items[0].path[0].node).toBe('search')
  })
})

describe('ring 2: content', () => {
  it('objections and facts feed the loop; drafts go to Draft written then Posted; superseded drafts drop', () => {
    const items = contentItems(raw({
      weekNotes: [{ week_start: '2026-11-30', top_objection: 'Too expensive', updated_at: at(20) }, { week_start: '2026-11-23', top_objection: null, updated_at: at(200) }],
      facts: [{ id: 1, kind: 'number', created_at: at(300), active: true }],
      drafts: [
        { id: 1, status: 'accepted', created_at: at(30), decided_at: at(29), posted_at: null, reject_reason: null, run_date: '2026-12-01' },
        { id: 2, status: 'posted', created_at: at(60), decided_at: at(59), posted_at: at(58), reject_reason: null, run_date: '2026-11-28' },
        { id: 3, status: 'superseded', created_at: at(90), decided_at: at(89), posted_at: null, reject_reason: null, run_date: '2026-11-27' },
      ],
      posts: [{ post_id: 'f1', source: 'frank', posted_at: at(100), first_seen_at: at(99), likes: 5, comment_count: 2, text_excerpt: null }],
    }))
    const by = (id: string) => items.find((i) => i.id === id)!
    expect(by('objection:2026-11-30').path[0].node).toBe('objection')
    expect(items.find((i) => i.id === 'objection:2026-11-23')).toBeUndefined()
    expect(by('fact:1').path[0].node).toBe('facts')
    expect(nodes([by('draft:1')])).toEqual([['draft']])
    expect(nodes([by('draft:2')])).toEqual([['draft', 'posted']])
    expect(nodes([by('draft:3')])).toEqual([['draft', 'draft!superseded']])
    expect(by('engage:f1').path[0].node).toBe('engagement')
  })
})

describe('ring 5: replies', () => {
  it('reply in → labelled → draft posted → sent → follow-up due; a not-interested reply drops at Labelled', () => {
    const items = replyItems(raw({
      replyInbound: [
        { id: 1, status: 'extracted', label: 'interested', person_name: 'Dana', company: 'Harbor', received_at: at(50), updated_at: at(49), deal_id: 'd1' },
        { id: 2, status: 'extracted', label: 'not_interested', person_name: 'Omar', company: 'Keystone', received_at: at(20), updated_at: at(19), deal_id: null },
        { id: 3, status: 'saved', label: null, person_name: null, company: null, received_at: at(1), updated_at: at(1), deal_id: null },
      ],
      replyDrafts: [{ id: 5, inbound_id: 1, deal_id: 'd1', kind: 'reply', status: 'sent', created_at: at(48), decided_at: at(47) }],
      replyThreads: [{ deal_id: 'd1', schedule: 'followup', next_due_at: at(-10), updated_at: at(46) }],
    }))
    expect(nodes(items)).toEqual([['in', 'labelled', 'draft', 'sent', 'followup'], ['in', 'labelled!not_interested'], ['in']])
    expect(items[2].label).toBe('Unnamed')
  })
})

describe('ring 6: outbound email, in order', () => {
  const job = (id: string, over: object = {}) => ({ id, name: 'List ' + id, status: 'completed', created_at: at(100), updated_at: at(90), total_rows: 100, valid_count: 80, invalid_count: 20, enrich: false, enriched_rows: 0, enrich_started: null, find_emails: false, emails_found: 0, finder_status: null, instantly_pushed: 0, instantly_status: null, ...over })
  it('a list moves Lead source → Verification → Enrichment → Email finding → Sequencer as it gains each', () => {
    const items = outboundItems(raw({
      jobs: [
        job('a'),
        job('b'),
        job('c', { enrich: true, enriched_rows: 10 }),
        job('d', { emails_found: 40 }),
        job('e', { instantly_pushed: 30 }),
        job('f', { status: 'cancelled' }),
      ],
      companyRuns: [{ id: 'r1', job_id: 'b', status: 'done', companies_total: 5, spent_usd: 0.4, max_usd: 2, created_at: at(95), finished_at: at(94) }, { id: 'r2', job_id: 'c', status: 'done', companies_total: 5, spent_usd: 0.4, max_usd: 2, created_at: at(95), finished_at: at(94) }],
    }))
    expect(items.map((i) => i.path[i.path.length - 1].node)).toEqual(['source', 'verify', 'enrich', 'finder', 'sequencer', 'source'])
    expect(items[5].path[items[5].path.length - 1].drop).toBe('cancelled')
  })

  it('sequence updates sit at Copy ghostwriter (rejected ones dropped), pushes at the Sequencer', () => {
    const items = outboundItems(raw({
      actions: [
        { id: 'x1', kind: 'update_sequence', status: 'executed', created_at: at(10), executed_at: at(9), decided_at: at(9) },
        { id: 'x2', kind: 'update_sequence', status: 'rejected', created_at: at(8), executed_at: null, decided_at: at(7) },
        { id: 'x3', kind: 'push_to_instantly', status: 'executed', created_at: at(6), executed_at: at(5), decided_at: at(5) },
        { id: 'x4', kind: 'pause_campaign', status: 'executed', created_at: at(4), executed_at: at(4), decided_at: at(4) },
      ],
    }))
    expect(nodes(items)).toEqual([['copy'], ['copy', 'copy!rejected'], ['sequencer']])
  })

  it('the ring is paused while no campaign is active, and shows its counts', () => {
    const paused = buildLive(raw({ campaigns: [{ status: 'paused', family: 'other' }, { status: 'draft', family: 'other' }] }))
    expect(paused.rings.find((r) => r.id === 'outbound')?.paused).toBeTruthy()
    const running = buildLive(raw({ campaigns: [{ status: 'active', family: 'other' }] }))
    expect(running.rings.find((r) => r.id === 'outbound')?.paused).toBeUndefined()
    expect(paused.rings.find((r) => r.id === 'pipeline')?.paused).toBeUndefined()
  })
})

describe('buildLive', () => {
  it('lists the nodes with no records as empty, never inventing items', () => {
    const p = buildLive(raw())
    expect(p.rings.map((r) => r.id)).toEqual(['pipeline', 'content', 'signal', 'hiring', 'reply', 'outbound'])
    for (const r of p.rings) {
      expect(r.items).toHaveLength(0)
      expect(r.empty).toEqual(r.nodes.map((n) => n.id))
    }
    expect(p.events).toEqual([])
  })

  it('turns cron history into pulses and a schedule, with the schedule filling the days before cron history', () => {
    const p = buildLive(raw({
      cron: [
        { jobname: 'lume-signal-tick', schedule: '5,35 * * * *', active: true, start_time: at(1), status: 'succeeded' },
        { jobname: 'lume-signal-tick', schedule: '5,35 * * * *', active: true, start_time: at(0.5), status: 'succeeded' },
      ],
    }))
    const sig = p.rings.find((r) => r.id === 'signal')!
    expect(sig.jobs).toHaveLength(1)
    expect(sig.jobs[0].next).toBeGreaterThan(NOW)
    expect(sig.pulses.filter((t) => t === Date.parse(at(1))).length).toBe(1)
    // Seven days of the tick is about 336 laps (real runs plus the schedule before them).
    expect(sig.pulses.length).toBeGreaterThan(300)
    expect(sig.pulses).toEqual([...sig.pulses].sort((a, b) => a - b))
  })

  it('bridges: a deal in the signals campaign whose account is a signal domain crosses Card sent → Conversation', () => {
    const p = buildLive(raw({
      deals: [deal('d1', 'Conversation', { created_at: at(5) })],
      accounts: [{ account_key: 'd:acme.example', domain: 'acme.example', deal_id: 'd1' }],
    }))
    const b = Object.fromEntries(p.bridges.map((x) => [x.id, x.crossings.length]))
    expect(b['card-conversation']).toBe(1)
    expect(b['draft-conversation']).toBe(0)
  })

  it('the feed lists one line per real event, newest first, without any contact detail', () => {
    const p = buildLive(raw({ people: [person(1, 'alerted'), person(2, 'skipped', { skip_reason: 'vendor' })] }))
    expect(p.events[0].at).toBeGreaterThanOrEqual(p.events[p.events.length - 1].at)
    expect(p.events.some((e) => e.text.includes('dropped at Owner-operator check: a vendor'))).toBe(true)
    expect(JSON.stringify(p)).not.toMatch(/@|\+?\d{3}[-. ]\d{3}[-. ]\d{4}/)
  })
})
