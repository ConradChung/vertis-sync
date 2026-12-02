import { describe, expect, it } from 'vitest'
import { countScoreboard, type StageChange } from '@/lib/scoreboard/count'
import { weekOf } from '@/lib/scoreboard/week'

const week = weekOf('2026-11-26T20:00:00Z') // Mon Nov 23 – Sun Nov 29, Pacific
const change = (deal_id: string, to: string | null, occurred_at: string): StageChange => ({ deal_id, to, occurred_at })

describe('countScoreboard', () => {
  it('counts deals that entered Conversation and Paid this week, and pilots whose start date is in it', () => {
    const counts = countScoreboard(
      [
        change('a', 'Conversation', '2026-11-23T09:00:00Z'),
        change('b', 'Conversation', '2026-11-25T18:00:00Z'),
        change('c', 'Demo', '2026-11-25T18:00:00Z'),
        change('d', 'Paid', '2026-11-27T01:00:00Z'),
      ],
      [
        { id: 'p1', pilot_start_date: '2026-11-23' },
        { id: 'p2', pilot_start_date: '2026-11-29' },
      ],
      week
    )
    expect(counts).toEqual({ conversations: 2, pilots_started: 2, pilots_paid: 1 })
  })

  it('a deal moved in and out of a stage counts once', () => {
    const counts = countScoreboard(
      [
        change('a', 'Conversation', '2026-11-23T10:00:00Z'),
        change('a', 'Replied', '2026-11-24T10:00:00Z'),
        change('a', 'Conversation', '2026-11-25T10:00:00Z'),
        change('p', 'Paid', '2026-11-25T10:00:00Z'),
        change('p', 'Pilot', '2026-11-25T11:00:00Z'),
        change('p', 'Paid', '2026-11-26T10:00:00Z'),
      ],
      [{ id: 'x', pilot_start_date: '2026-11-24' }, { id: 'x', pilot_start_date: '2026-11-24' }],
      week
    )
    expect(counts).toEqual({ conversations: 1, pilots_started: 1, pilots_paid: 1 })
  })

  it('the week runs Monday 00:00 to the next Monday 00:00 Pacific: the edges', () => {
    const counts = countScoreboard(
      [
        change('before', 'Conversation', '2026-11-23T07:59:59Z'), // Sunday 23:59:59 PT
        change('first', 'Conversation', '2026-11-23T08:00:00Z'), // Monday 00:00 PT
        change('last', 'Conversation', '2026-11-30T07:59:59Z'), // Sunday 23:59:59 PT
        change('after', 'Conversation', '2026-11-30T08:00:00Z'), // next Monday
      ],
      [
        { id: 'sun-before', pilot_start_date: '2026-11-22' },
        { id: 'mon', pilot_start_date: '2026-11-23' },
        { id: 'next-mon', pilot_start_date: '2026-11-30' },
      ],
      week
    )
    expect(counts).toEqual({ conversations: 2, pilots_started: 1, pilots_paid: 0 })
  })

  it('other stages, rows without a target and unreadable times count for nothing; an empty week is zeros', () => {
    expect(
      countScoreboard(
        [change('a', 'Pilot', '2026-11-25T10:00:00Z'), change('b', null, '2026-11-25T10:00:00Z'), change('c', 'Paid', 'not a date'), change('d', 'conversation', '2026-11-25T10:00:00Z')],
        [{ id: 'n', pilot_start_date: null }],
        week
      )
    ).toEqual({ conversations: 0, pilots_started: 0, pilots_paid: 0 })
    expect(countScoreboard([], [], week)).toEqual({ conversations: 0, pilots_started: 0, pilots_paid: 0 })
  })
})

describe('conversation history (the Today chart)', () => {
  it('is eight Monday-to-Monday weeks, oldest first, ending with the current one', async () => {
    const { historyWeeks, HISTORY_WEEKS } = await import('@/lib/scoreboard/count')
    const weeks = historyWeeks(new Date('2026-11-26T20:00:00Z'))
    expect(weeks).toHaveLength(HISTORY_WEEKS)
    expect(weeks[weeks.length - 1].start).toBe('2026-11-23')
    expect(weeks[0].start).toBe('2026-10-05')
    for (let i = 1; i < weeks.length; i++) expect(weeks[i - 1].end).toBe(weeks[i].start)
  })

  it('counts each deal once per week it entered Conversation, and ignores other stages', async () => {
    const { conversationHistory, historyWeeks } = await import('@/lib/scoreboard/count')
    const weeks = historyWeeks(new Date('2026-11-26T20:00:00Z'))
    const changes = [
      { deal_id: 'a', to: 'Conversation', occurred_at: '2026-11-24T15:00:00Z' },
      { deal_id: 'a', to: 'Conversation', occurred_at: '2026-11-25T15:00:00Z' },
      { deal_id: 'b', to: 'Conversation', occurred_at: '2026-11-17T15:00:00Z' },
      { deal_id: 'c', to: 'Paid', occurred_at: '2026-11-24T15:00:00Z' },
      { deal_id: 'd', to: 'Conversation', occurred_at: '2026-09-01T15:00:00Z' },
    ]
    expect(conversationHistory(changes, weeks)).toEqual([0, 0, 0, 0, 0, 0, 1, 1])
  })
})

describe('conversationsSamePointLastWeek (the fair comparison for the delta chip)', () => {
  it('counts last week only up to the same moment of the week as now', async () => {
    const { conversationsSamePointLastWeek } = await import('@/lib/scoreboard/count')
    // Thursday 26 Nov 2026 12:00 in the owner's zone is ~3.5 days into the week; the week before began Monday 16 Nov.
    const now = new Date('2026-11-26T20:00:00Z')
    const changes = [
      { deal_id: 'a', to: 'Conversation', occurred_at: '2026-11-17T15:00:00Z' }, // Tuesday last week: before the same point
      { deal_id: 'b', to: 'Conversation', occurred_at: '2026-11-19T10:00:00Z' }, // Thursday morning: before
      { deal_id: 'c', to: 'Conversation', occurred_at: '2026-11-21T15:00:00Z' }, // Saturday last week: after the same point
      { deal_id: 'd', to: 'Paid', occurred_at: '2026-11-17T15:00:00Z' },
      { deal_id: 'e', to: 'Conversation', occurred_at: '2026-11-24T15:00:00Z' }, // this week
    ]
    expect(conversationsSamePointLastWeek(changes, now)).toBe(2)
  })

  it('is zero early in the week when nothing had happened yet by this point last week', async () => {
    const { conversationsSamePointLastWeek } = await import('@/lib/scoreboard/count')
    const monday = new Date('2026-11-23T14:00:00Z')
    expect(conversationsSamePointLastWeek([{ deal_id: 'x', to: 'Conversation', occurred_at: '2026-11-20T15:00:00Z' }], monday)).toBe(0)
  })
})

describe('scoreboardHistory (the three Today charts)', () => {
  it('gives conversations, pilots started and pilots paid per week, oldest first', async () => {
    const { historyWeeks, scoreboardHistory } = await import('@/lib/scoreboard/count')
    const weeks = historyWeeks(new Date('2026-11-26T20:00:00Z'))
    const changes = [
      { deal_id: 'a', to: 'Conversation', occurred_at: '2026-11-24T15:00:00Z' },
      { deal_id: 'b', to: 'Paid', occurred_at: '2026-11-17T15:00:00Z' },
    ]
    const starts = [{ id: 'c', pilot_start_date: '2026-11-18' }, { id: 'd', pilot_start_date: '2026-11-25' }]
    const h = scoreboardHistory(changes, starts, weeks)
    expect(h.conversations).toEqual([0, 0, 0, 0, 0, 0, 0, 1])
    expect(h.pilots_paid).toEqual([0, 0, 0, 0, 0, 0, 1, 0])
    expect(h.pilots_started).toEqual([0, 0, 0, 0, 0, 0, 1, 1])
  })
})
