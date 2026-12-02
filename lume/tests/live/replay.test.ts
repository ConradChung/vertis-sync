import { describe, expect, it } from 'vitest'
import { bridgeCount, capDots, DAY, DOT_CAP, feedAt, lastThrough, placeItems, pulsesBetween, ringState, timelineAt, windowMs } from '@/lib/live/replay'
import { RING_BY_ID } from '@/lib/live/rings'
import type { LiveEvent, LiveItem } from '@/lib/live/types'

const NOW = Date.parse('2026-12-02T12:00:00Z')
const H = 3_600_000
const item = (id: string, path: { node: string; at: number; drop?: string }[]): LiveItem => ({ id, ring: 'signal', label: id, path })
const ring = (items: LiveItem[]) => ({ nodes: RING_BY_ID.signal.nodes, items })

describe('placeItems and ringState at a point in time', () => {
  const items = [
    item('a', [{ node: 'captured', at: NOW - 30 * H }, { node: 'operator', at: NOW - 20 * H }, { node: 'doors', at: NOW - 5 * H }]),
    item('b', [{ node: 'captured', at: NOW - 30 * H }, { node: 'operator', at: NOW - 10 * H, drop: 'vendor' }]),
    item('c', [{ node: 'captured', at: NOW - 2 * H }]),
  ]

  it('an item is absent before its first step, then at the last step reached', () => {
    expect(placeItems(items, NOW - 40 * H)).toEqual([])
    expect(placeItems(items, NOW - 25 * H).map((p) => [p.item.id, p.node])).toEqual([['a', 'captured'], ['b', 'captured']])
    expect(placeItems(items, NOW).map((p) => [p.item.id, p.node])).toEqual([['a', 'doors'], ['b', 'operator'], ['c', 'captured']])
  })

  it('counts exclude dropped items, which are counted separately with their top reason', () => {
    const s = ringState(ring(items), NOW)
    expect(s.captured.count).toBe(1)
    expect(s.operator.count).toBe(0)
    expect(s.operator.dropped).toBe(1)
    expect(s.operator.topReason).toBe('a vendor')
    expect(s.doors.count).toBe(1)
    expect(s.email.count).toBe(0)
  })

  it('the same data replays: an hour ago the item was still at the earlier node', () => {
    expect(ringState(ring(items), NOW - 12 * H).operator.count).toBe(1)
    expect(ringState(ring(items), NOW - 12 * H).doors.count).toBe(0)
  })

  it('top reason is the most common one', () => {
    const many = [1, 2, 3].map((n) => item('x' + n, [{ node: 'operator', at: NOW - H, drop: n < 3 ? 'triage_no' : 'vendor' }]))
    expect(ringState(ring(many), NOW).operator.topReason).toBe('not a fit')
  })
})

describe('the dot cap', () => {
  it('draws at most 12 dots and reports the rest as +N', () => {
    expect(DOT_CAP).toBe(12)
    const c = capDots(Array.from({ length: 30 }, (_, i) => i))
    expect(c.shown).toHaveLength(12)
    expect(c.more).toBe(18)
    expect(capDots([1, 2, 3])).toEqual({ shown: [1, 2, 3], more: 0 })
  })

  it('the nodes show the newest dots first', () => {
    const many = Array.from({ length: 15 }, (_, i) => item('i' + i, [{ node: 'captured', at: NOW - (20 - i) * H }]))
    const s = ringState(ring(many), NOW)
    expect(s.captured.count).toBe(15)
    expect(s.captured.here[0].item.id).toBe('i14')
    expect(capDots(s.captured.here).more).toBe(3)
  })
})

describe('lastThrough', () => {
  it('lists the items that passed a node, where each went next, and why one was dropped', () => {
    const items = [
      item('a', [{ node: 'captured', at: NOW - 30 * H }, { node: 'operator', at: NOW - 20 * H }]),
      item('b', [{ node: 'captured', at: NOW - 25 * H }, { node: 'operator', at: NOW - 24 * H, drop: 'vendor' }]),
      item('c', [{ node: 'captured', at: NOW - 2 * H }]),
    ]
    const t = lastThrough(ring(items), 'operator', NOW)
    expect(t.map((x) => [x.item.id, x.next, x.drop])).toEqual([['a', null, null], ['b', null, 'vendor']])
    const c = lastThrough(ring(items), 'captured', NOW)
    expect(c.map((x) => [x.item.id, x.next])).toEqual([['c', null], ['b', 'operator'], ['a', 'operator']])
  })
})

describe('the replay timeline builder', () => {
  it('7 days in 40 seconds: the playhead runs from now - 7 d to now', () => {
    expect(windowMs('7d')).toBe(7 * DAY)
    expect(timelineAt(NOW, '7d', 0)).toMatchObject({ t: NOW - 7 * DAY, done: false, progress: 0 })
    expect(timelineAt(NOW, '7d', 20_000).t).toBe(NOW - 3.5 * DAY)
    const end = timelineAt(NOW, '7d', 40_000)
    expect(end.t).toBe(NOW)
    expect(end.done).toBe(true)
    expect(timelineAt(NOW, '7d', 99_000).t).toBe(NOW)
  })

  it('24 hours runs the same way over its own window', () => {
    expect(timelineAt(NOW, '24h', 10_000).t).toBe(NOW - 18 * H)
  })

  it('the feed is the events up to the playhead, newest first', () => {
    const ev: LiveEvent[] = [NOW - H, NOW - 5 * H, NOW - 9 * H].map((at, i) => ({ at, ring: 'signal', node: 'seen', name: 'e' + i }))
    expect(feedAt(ev, NOW - 4 * H).map((e) => e.name)).toEqual(['e1', 'e2'])
    expect(feedAt(ev, NOW).map((e) => e.name)).toEqual(['e0', 'e1', 'e2'])
    expect(feedAt(ev, NOW, 1)).toHaveLength(1)
  })

  it('pulses fall in (from, to] and can be thinned to one per gap', () => {
    const pulses = [NOW - 3 * H, NOW - 2 * H, NOW - 2 * H + 60_000, NOW - H]
    expect(pulsesBetween({ pulses }, NOW - 3 * H, NOW)).toEqual([NOW - 2 * H, NOW - 2 * H + 60_000, NOW - H])
    expect(pulsesBetween({ pulses }, NOW - 4 * H, NOW, 30 * 60_000)).toEqual([NOW - 3 * H, NOW - 2 * H, NOW - H])
  })

  it('counts what crossed a bridge in the selected window', () => {
    const b = { crossings: [NOW - 30 * H, NOW - 5 * H, NOW - H] }
    expect(bridgeCount(b, NOW - DAY, NOW)).toBe(2)
    expect(bridgeCount(b, NOW - 7 * DAY, NOW)).toBe(3)
  })
})
