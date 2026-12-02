import { bridgeCurve, nodeAngle, outward, polar, type Bridge, type Pt } from '@/lib/live/geometry'
import { RING_BY_ID } from '@/lib/live/rings'
import type { LiveBridge, RingId } from '@/lib/live/types'

/**
 * The desktop canvas (SVG units). The five loops sit on a regular pentagon
 * around the pipeline, all the same size; the pipeline is centred at 1.6x their
 * diameter. `a0` is the angle of a ring's first node (clockwise from the top),
 * chosen so no label lands on another ring, another label or a bridge.
 */
export const CANVAS = { w: 860, h: 700 }
export const CENTER: Pt = { x: 430, y: 376 }
export const OUTER_R = 68
export const CENTER_R = 109
export const PENTAGON_R = 274
export const NODE_R = 11

const onPentagon = (deg: number): Pt => polar(CENTER.x, CENTER.y, PENTAGON_R, deg)

export const RING_LAYOUT: Record<RingId, { cx: number; cy: number; r: number; a0: number }> = {
  pipeline: { cx: CENTER.x, cy: CENTER.y, r: CENTER_R, a0: 114 },
  content: { ...pt(onPentagon(0)), r: OUTER_R, a0: 102 },
  signal: { ...pt(onPentagon(72)), r: OUTER_R, a0: 30 },
  hiring: { ...pt(onPentagon(144)), r: OUTER_R, a0: 96 },
  reply: { ...pt(onPentagon(216)), r: OUTER_R, a0: 204 },
  outbound: { ...pt(onPentagon(288)), r: OUTER_R, a0: 324 },
}

function pt(p: Pt) {
  return { cx: p.x, cy: p.y }
}

/** The phone shows one ring at a time. */
export const PHONE_CANVAS = { w: 360, h: 390, cx: 180, cy: 198, r: 70 }

export function nodePoint(ring: RingId, node: string, layout = RING_LAYOUT): Pt {
  const def = RING_BY_ID[ring]
  const i = def.nodes.findIndex((n) => n.id === node)
  const l = layout[ring]
  return polar(l.cx, l.cy, l.r, l.a0 + nodeAngle(Math.max(0, i), def.nodes.length))
}

/** The curve for a bridge: out of its source node and into the node it feeds. */
export function bridgeGeometry(b: Pick<LiveBridge, 'from' | 'to'>, layout = RING_LAYOUT): Bridge {
  const a = nodePoint(b.from.ring, b.from.node, layout)
  const z = nodePoint(b.to.ring, b.to.node, layout)
  const la = layout[b.from.ring]
  const lz = layout[b.to.ring]
  return bridgeCurve(a, outward({ x: la.cx, y: la.cy }, a), z, outward({ x: lz.cx, y: lz.cy }, z), NODE_R)
}
