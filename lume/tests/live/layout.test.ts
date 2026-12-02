import { describe, expect, it } from 'vitest'
import { sampleBridge } from '@/lib/live/geometry'
import { bridgeGeometry, CANVAS, CENTER, CENTER_R, OUTER_R, PENTAGON_R, RING_LAYOUT } from '@/lib/live/layout'

const OUTER = ['content', 'signal', 'hiring', 'reply', 'outbound'] as const
const BRIDGES = [
  ['content', 'engagement', 'signal', 'seen'],
  ['pipeline', 'referral', 'content', 'objection'],
  ['signal', 'card', 'pipeline', 'conversation'],
  ['hiring', 'draft', 'pipeline', 'conversation'],
  ['reply', 'followup', 'pipeline', 'demo'],
  ['outbound', 'sequencer', 'reply', 'in'],
] as const

describe('the canvas layout', () => {
  it('the five outer rings are the same size and sit evenly on a regular pentagon around the centre', () => {
    for (const id of OUTER) expect(RING_LAYOUT[id].r).toBe(OUTER_R)
    const angles = OUTER.map((id) => Math.atan2(RING_LAYOUT[id].cx - CENTER.x, -(RING_LAYOUT[id].cy - CENTER.y)) * (180 / Math.PI))
    angles.forEach((a, i) => expect(((a % 360) + 360) % 360).toBeCloseTo(i * 72, 6))
    for (const id of OUTER) expect(Math.hypot(RING_LAYOUT[id].cx - CENTER.x, RING_LAYOUT[id].cy - CENTER.y)).toBeCloseTo(PENTAGON_R, 6)
  })

  it('the pipeline ring is centred and about 1.6x the outer diameter', () => {
    expect(RING_LAYOUT.pipeline).toMatchObject({ cx: CENTER.x, cy: CENTER.y, r: CENTER_R })
    expect(CENTER_R / OUTER_R).toBeGreaterThan(1.5)
    expect(CENTER_R / OUTER_R).toBeLessThan(1.7)
  })

  it('no two rings overlap and there is breathing room between them', () => {
    const ids = Object.keys(RING_LAYOUT) as (keyof typeof RING_LAYOUT)[]
    for (const a of ids) for (const b of ids) {
      if (a >= b) continue
      const gap = Math.hypot(RING_LAYOUT[a].cx - RING_LAYOUT[b].cx, RING_LAYOUT[a].cy - RING_LAYOUT[b].cy) - RING_LAYOUT[a].r - RING_LAYOUT[b].r
      expect(gap, a + ' / ' + b).toBeGreaterThan(40)
    }
  })

  it('every ring fits inside the canvas', () => {
    for (const l of Object.values(RING_LAYOUT)) {
      expect(l.cx - l.r).toBeGreaterThan(0)
      expect(l.cx + l.r).toBeLessThan(CANVAS.w)
      expect(l.cy - l.r).toBeGreaterThan(0)
      expect(l.cy + l.r).toBeLessThan(CANVAS.h)
    }
  })
})

describe('bridges', () => {
  it('each bridge runs outside every ring: never through the centre ring or another loop', () => {
    for (const [fr, fn, tr, tn] of BRIDGES) {
      const g = bridgeGeometry({ from: { ring: fr, node: fn }, to: { ring: tr, node: tn } })
      sampleBridge(g, 60).forEach((p, i, arr) => {
        // The first and last few samples are the node's own surroundings.
        if (i < 5 || i > arr.length - 6) return
        for (const [id, l] of Object.entries(RING_LAYOUT)) expect(Math.hypot(p.x - l.cx, p.y - l.cy), fr + '.' + fn + ' vs ' + id).toBeGreaterThan(l.r + 6)
      })
    }
  })

  it('each leaves its source node and ends in an arrowhead at the node it feeds', () => {
    const g = bridgeGeometry({ from: { ring: 'signal', node: 'card' }, to: { ring: 'pipeline', node: 'conversation' } })
    expect(g.d.startsWith('M ')).toBe(true)
    expect(g.d).toContain(' C ')
    expect(g.head.startsWith('M ')).toBe(true)
    expect(g.head.endsWith('Z')).toBe(true)
  })
})
