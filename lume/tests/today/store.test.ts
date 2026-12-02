import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getScoreboard: vi.fn(),
  getConversationHistory: vi.fn(),
  loadAllRows: vi.fn(),
  loadWaitingReplies: vi.fn(),
  getPilotDeals: vi.fn(),
  listOpenTasksDue: vi.fn(),
}))
vi.mock('@/lib/scoreboard/store', () => ({ getScoreboard: m.getScoreboard, getConversationHistory: m.getConversationHistory }))
vi.mock('@/lib/signals/store', () => ({ loadAllRows: m.loadAllRows }))
vi.mock('@/lib/replies/store', () => ({ loadWaitingReplies: m.loadWaitingReplies }))
vi.mock('@/lib/crm/service', () => ({ getPilotDeals: m.getPilotDeals }))
vi.mock('@/lib/tasks/store', () => ({ listOpenTasksDue: m.listOpenTasksDue }))

import { loadToday } from '@/lib/today/store'

const extra = { history: [0, 1, 0, 2, 1, 0, 3, 4], prev_to_date: 2, pilots_started_history: [0, 0, 0, 0, 1, 0, 0, 1], pilots_paid_history: [0, 0, 0, 0, 0, 0, 0, 0] }
const now = new Date('2026-11-26T20:00:00Z') // Thu noon Pacific
const board = { week: { start: '2026-11-23', end: '2026-11-30', label: 'Nov 23 – Nov 29' }, counts: { conversations: 2, pilots_started: 1, pilots_paid: 0 }, top_objection: null }
const reply = (id: string, received_at: string) => ({ reply_to_uuid: id, campaign_id: 'c', lead_email: `${id}@x.co`, lead_name: null, company: null, subject: null, untrusted_excerpt: null, received_at, deal_id: null, draft_action_id: null })
const pilot = (id: string, start: string | null, over: Record<string, unknown> = {}) => ({
  id, campaign_id: 'c', email: `${id}@x.co`, name: id, company: `${id} PM`, stage: 'Pilot', pilot_start_date: start, pilot_checkin_10_done_at: null, pilot_checkin_25_done_at: null, referral_asked_at: null, ...over,
})

const signal = (key: string, name: string, o: Record<string, unknown> = {}) => ({
  key, name, aliases: [], domain: null, sources: ['hiring'], count: 1, newest: { source: 'hiring', label: 'Hiring: Regional PM', at: '2026-11-25T00:00:00Z', url: null },
  phone: null, contacts: [], events: [], latest: {}, warmth: { tier: 2, at: '2026-11-25T00:00:00Z' }, state_key: key, status: 'new', touches: { email: null, linkedin: null, call: null }, deal_id: null, ...o,
})

beforeEach(() => {
  vi.clearAllMocks()
  m.getScoreboard.mockResolvedValue(board)
  m.getConversationHistory.mockResolvedValue(extra)
  m.loadAllRows.mockResolvedValue({
    failed: [],
    rows: [
      signal('d:acme.com', 'Acme PM', { sources: ['hiring', 'influencer'] }),
      signal('n:touched', 'Touched Co', { touches: { email: '2026-11-25T00:00:00Z', linkedin: null, call: null } }),
      signal('n:working', 'Working Co', { status: 'working' }),
      signal('r:pm_dave', 'u/pm_dave', { sources: ['reddit'] }),
    ],
  })
  m.loadWaitingReplies.mockResolvedValue([reply('fresh', '2026-11-26T19:58:00Z'), reply('late', '2026-11-26T18:00:00Z'), reply('later', '2026-11-26T10:00:00Z')])
  m.getPilotDeals.mockResolvedValue([pilot('a', '2026-11-16'), pilot('b', '2026-11-20'), pilot('c', '2026-11-01', { pilot_checkin_10_done_at: '2026-11-11T00:00:00Z' })])
  m.listOpenTasksDue.mockResolvedValue([
    { id: 't1', title: 'Send Frank the recap', due_at: '2026-11-25T17:00:00Z', all_day: true, status: 'scheduled', action_id: null, linear_url: null },
    { id: 't2', title: 'Call Acme', due_at: '2026-11-26T22:00:00Z', all_day: false, status: 'scheduled', action_id: null, linear_url: null },
  ])
})

describe('loadToday (the Today queue)', () => {
  it('orders signals warmest first: commented on his post, reacted to it, hiring, the rest; newest first inside each', async () => {
    const w = (tier: number, at: string) => ({ warmth: { tier, at } })
    m.loadAllRows.mockResolvedValue({
      failed: [],
      rows: [
        signal('n:inf-new', 'Influencer New', { sources: ['influencer'], ...w(3, '2026-11-26T00:00:00Z') }),
        signal('n:hire-old', 'Hire Old', w(2, '2026-11-10T00:00:00Z')),
        signal('r:anon', 'u/anon', { sources: ['reddit'], ...w(3, '2026-11-26T05:00:00Z') }),
        signal('n:react', 'Reactor', { sources: ['comment'], ...w(1, '2026-11-25T00:00:00Z') }),
        signal('n:comment-old', 'Commenter Old', { sources: ['comment'], ...w(0, '2026-11-01T00:00:00Z') }),
        signal('n:hire-new', 'Hire New', w(2, '2026-11-24T00:00:00Z')),
        signal('n:comment-new', 'Commenter New', { sources: ['comment', 'hiring'], ...w(0, '2026-11-20T00:00:00Z') }),
      ],
    })
    const t = await loadToday(now)
    expect(t.queue.signals.items.map((s) => s.key)).toEqual(['n:comment-new', 'n:comment-old', 'n:react', 'n:hire-new', 'n:hire-old', 'n:inf-new'])
    expect(t.queue.signals.total).toBe(6)
  })

  it('queues untouched signals, replies waiting over 5 minutes, check-ins due and tasks due', async () => {
    const t = await loadToday(now)
    expect(t.today).toBe('2026-11-26')
    expect(t.scoreboard).toEqual({ ...board, ...extra })
    // Only accounts still new with no touch ticked; a touched or working one is not in the queue,
    // and a Reddit-only account is research, not a lead: not listed and not counted.
    expect(t.queue.signals.total).toBe(1)
    expect(t.queue.signals.items).toEqual([
      { key: 'd:acme.com', company: 'Acme PM', untrusted_detail: 'Hiring: Regional PM', sources: ['Hiring', 'Influencer reaction'], at: '2026-11-25T00:00:00Z', href: '/signals' },
    ])
    // Only replies past 60 minutes, longest first; `open` still counts all three.
    expect(t.queue.replies.items.map((r) => r.reply_to_uuid)).toEqual(['later', 'late'])
    expect(t.queue.replies.open).toBe(3)
    // a: day 10 due today; c: day 10 done, day 25 due today; b: nothing yet.
    expect(t.queue.checkins.map((c) => [c.deal_id, c.day, c.days_late])).toEqual([['a', 10, 0], ['c', 25, 0]])
    expect(t.queue.tasks.map((x) => [x.id, x.overdue])).toEqual([['t1', true], ['t2', false]])
    expect(t.errors).toEqual([])
    // Tasks are read up to the end of today in the owner zone (midnight Pacific).
    expect(m.listOpenTasksDue).toHaveBeenCalledWith('2026-11-27T08:00:00.000Z')
  })

  it('one failing section is named and the rest still load', async () => {
    m.loadAllRows.mockRejectedValue(new Error('boom'))
    m.getScoreboard.mockRejectedValue(new Error('boom'))
    const t = await loadToday(now)
    expect(t.errors.sort()).toEqual(['scoreboard', 'signals'])
    expect(t.scoreboard).toBeNull()
    expect(t.queue.signals).toEqual({ items: [], total: 0 })
    expect(t.queue.checkins).toHaveLength(2)
    expect(t.queue.tasks).toHaveLength(2)
  })
})
