import { nodeAngle, polar, type Pt } from '@/lib/live/geometry'
import { RING_BY_ID } from '@/lib/live/rings'
import type { RingId } from '@/lib/live/types'

/**
 * Where each ring sits on the desktop canvas (SVG units): the pipeline in the
 * centre, the five loops around it. `a0` is the angle of a ring's first node
 * (clockwise from the top): the pipeline's nodes point into the gaps between
 * the loops, and Conversation faces the signal and hiring loops that feed it.
 */
export const CANVAS = { w: 860, h: 660 }
export const CENTER: Pt = { x: 430, y: 336 }
export const RING_LAYOUT: Record<RingId, { cx: number; cy: number; r: number; a0: number }> = {
  pipeline: { cx: 430, cy: 336, r: 112, a0: 108 },
  content: { cx: 430, cy: 84, r: 64, a0: 0 },
  signal: { cx: 702, cy: 262, r: 64, a0: 0 },
  hiring: { cx: 578, cy: 544, r: 64, a0: 0 },
  reply: { cx: 282, cy: 544, r: 64, a0: 0 },
  outbound: { cx: 158, cy: 262, r: 64, a0: 0 },
}

/** The phone shows one ring at a time. */
export const PHONE_CANVAS = { w: 360, h: 340, cx: 180, cy: 170, r: 82 }

export function nodePoint(ring: RingId, node: string, layout = RING_LAYOUT): Pt {
  const def = RING_BY_ID[ring]
  const i = def.nodes.findIndex((n) => n.id === node)
  const l = layout[ring]
  return polar(l.cx, l.cy, l.r, l.a0 + nodeAngle(Math.max(0, i), def.nodes.length))
}
