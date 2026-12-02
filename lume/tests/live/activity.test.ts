import { describe, expect, it } from 'vitest'
import { activeArcs, bridgeActive, recentArrivals } from '@/lib/live/activity'
import { buildFeed } from '@/lib/live/feed'
import { RING_BY_ID } from '@/lib/live/rings'
import type { LiveEvent, LiveItem, LiveRing } from '@/lib/live/types'

const NOW = Date.parse('2026-12-02T12:00:00Z')
const H = 3_600_000
const nodes = RING_BY_ID.signal.nodes
const item = (id: string, path: { node: string; at: number; drop?: string }[]): LiveItem => ({ id, ring: 'signal', label: id, path })

describe('activeArcs: where activity is on a ring', () => {
  it('draws the arc from the node an item just left to the node it is at, once per pair', () => {
    const items = [
      item('a', [{ node: 'captured', at: NOW - 5 * H }, { node: 'operator', at: NOW - H }]),
      item('b', [{ node: 'captured', at: NOW - 6 * H }, { node: 'operator', at: NOW - 2 * H }]),
      item('c', [{ node: 'operator', at: NOW - 3 * H }, { node: 'doors', at: NOW - 2 * H }]),
    ]
    expect(activeArcs({ nodes, items }, NOW, 24 * H)).toEqual([{ from: 1, to: 2, count: 2 }, { from: 2, to: 3, count: 1 }])
  })

  it('ignores items that did not move, dropped items, and moves older than the window', () => {
    const items = [
      item('still', [{ node: 'captured', at: NOW - H }]),
      item('dropped', [{ node: 'captured', at: NOW - 3 * H }, { node: 'operator', at: NOW - H, drop: 'vendor' }]),
      item('old', [{ node: 'captured', at: NOW - 90 * H }, { node: 'operator', at: NOW - 80 * H }]),
    ]
    expect(activeArcs({ nodes, items }, NOW, 24 * H)).toEqual([])
  })

  it('follows time: before the move there is no arc', () => {
    const items = [item('a', [{ node: 'captured', at: NOW - 5 * H }, { node: 'operator', at: NOW - H }])]
    expect(activeArcs({ nodes, items }, NOW - 2 * H, 24 * H)).toEqual([])
  })
})

describe('recentArrivals and bridgeActive (the blooms and the lit bridges)', () => {
  const items = [item('a', [{ node: 'captured', at: NOW - 5 * H }, { node: 'operator', at: NOW - 60_000 }]), item('b', [{ node: 'captured', at: NOW - 2 * H }])]
  it('lists the dots that arrived within the window, with their arrival time', () => {
    expect(recentArrivals(items, NOW, 2 * 60_000)).toEqual(['a:' + (NOW - 60_000)])
    expect(recentArrivals(items, NOW, 10 * H).sort()).toEqual(['a:' + (NOW - 60_000), 'b:' + (NOW - 2 * H)].sort())
  })

  it('a bridge is lit while something crossed it within the window', () => {
    const b = { crossings: [NOW - 30 * H, NOW - 1000] }
    expect(bridgeActive(b, NOW, 5000)).toBe(true)
    expect(bridgeActive(b, NOW - 10_000, 5000)).toBe(false)
    expect(bridgeActive({ crossings: [] }, NOW, 5000)).toBe(false)
  })
})

describe('the feed: one clean line per event', () => {
  const ring = (id: 'signal' | 'hiring', pulses: number[]): LiveRing => ({ id, label: id, accent: id === 'signal' ? 'orange' : 'yellow', nodes: RING_BY_ID[id].nodes, items: [], pulses, jobs: [], empty: [] })
  const ev = (at: number, node: string, name: string, drop?: string): LiveEvent => ({ at, ring: 'signal', node, name, ...(drop ? { drop } : {}) })

  it('says the step reached and the name; a drop says why', () => {
    const lines = buildFeed({ rings: [ring('signal', [])], events: [ev(NOW - H, 'card', 'Ada'), ev(NOW - 2 * H, 'operator', 'Bo', 'vendor')] }, NOW)
    expect(lines.map((l) => [l.step, l.text, l.dropped])).toEqual([['Card sent', 'Ada', false], ['Owner-operator check', 'Bo · dropped: a vendor', true]])
  })

  it('folds identical consecutive events into one line', () => {
    const lines = buildFeed({ rings: [ring('signal', [])], events: [ev(NOW - H, 'operator', 'A', 'vendor'), ev(NOW - 2 * H, 'operator', 'B', 'vendor'), ev(NOW - 3 * H, 'operator', 'C', 'vendor'), ev(NOW - 4 * H, 'card', 'D')] }, NOW)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatchObject({ count: 3, text: 'A, B +1 · dropped: a vendor' })
    expect(lines[1]).toMatchObject({ count: 1, text: 'D' })
  })

  it('a loop that ran since its last event says "N runs, nothing new" once, and none when it did not run', () => {
    const lines = buildFeed({ rings: [ring('signal', [NOW - 3 * H, NOW - 2 * H, NOW - H, NOW - 5 * H]), ring('hiring', [])], events: [ev(NOW - 4 * H, 'card', 'Ada')] }, NOW)
    expect(lines.map((l) => l.text)).toEqual(['3 runs, nothing new', 'Ada'])
    expect(lines[0].step).toBe('')
    const single = buildFeed({ rings: [ring('signal', [NOW - H])], events: [] }, NOW)
    expect(single[0].text).toBe('1 run, nothing new')
    expect(buildFeed({ rings: [ring('signal', [])], events: [] }, NOW)).toEqual([])
  })

  it('the feed follows the playhead: later events and runs are not shown yet', () => {
    const lines = buildFeed({ rings: [ring('signal', [NOW - H])], events: [ev(NOW - H, 'card', 'Ada')] }, NOW - 2 * H)
    expect(lines).toEqual([])
  })
})
