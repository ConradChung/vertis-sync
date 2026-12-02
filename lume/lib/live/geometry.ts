/** SVG geometry for the rings (pure). Angles run clockwise from the top. */
export interface Pt {
  x: number
  y: number
}

export const polar = (cx: number, cy: number, r: number, deg: number): Pt => {
  const a = ((deg - 90) * Math.PI) / 180
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
}

/** The angle of node `i` of `n`, evenly spaced from the top. */
export const nodeAngle = (i: number, n: number) => (360 * i) / n

/** A full circle as path data starting at the top and running clockwise (what `offset-path` follows). */
export const circlePath = (cx: number, cy: number, r: number) => `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r}`

/** An arc from angle a to b (clockwise). */
export function arcPath(cx: number, cy: number, r: number, a: number, b: number): string {
  const s = polar(cx, cy, r, a)
  const e = polar(cx, cy, r, b)
  const large = (((b - a) % 360) + 360) % 360 > 180 ? 1 : 0
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`
}

/** An arrowhead (a small triangle) on the ring at `deg`, pointing the way the ring runs. */
export function arrowhead(cx: number, cy: number, r: number, deg: number, size = 4): string {
  const p = polar(cx, cy, r, deg)
  // The clockwise tangent at this point.
  const a = ((deg - 90) * Math.PI) / 180
  const tx = -Math.sin(a)
  const ty = Math.cos(a)
  const nx = Math.cos(a)
  const ny = Math.sin(a)
  const tip = { x: p.x + tx * size, y: p.y + ty * size }
  const l = { x: p.x - tx * size * 0.6 + nx * size * 0.7, y: p.y - ty * size * 0.6 + ny * size * 0.7 }
  const rr = { x: p.x - tx * size * 0.6 - nx * size * 0.7, y: p.y - ty * size * 0.6 - ny * size * 0.7 }
  return `M ${tip.x} ${tip.y} L ${l.x} ${l.y} L ${rr.x} ${rr.y} Z`
}

/** A bridge: a hairline curve from a to b bowed toward `through` (the canvas centre). */
export function bridgePath(a: Pt, b: Pt, through: Pt, bow = 0.35): string {
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const c = { x: mx + (through.x - mx) * bow, y: my + (through.y - my) * bow }
  return `M ${a.x} ${a.y} Q ${c.x} ${c.y} ${b.x} ${b.y}`
}

/**
 * Where a cluster dot sits relative to its node, in the node's own frame (the node
 * is at the top of the ring, so +y points inward): a small grid of four across
 * on the inside of the ring, where no label is, so up to 12 never overlap.
 */
export function clusterOffset(k: number, gap = 6, start = 15): Pt {
  const row = Math.floor(k / 4)
  const col = k % 4
  return { x: (col - 1.5) * gap, y: start + row * gap }
}

/** The unit vector pointing outward from a ring's centre through a point on it. */
export function outward(center: Pt, p: Pt): Pt {
  const dx = p.x - center.x
  const dy = p.y - center.y
  const d = Math.hypot(dx, dy) || 1
  return { x: dx / d, y: dy / d }
}

export interface Bridge {
  /** Path data for the curve (one cubic). */
  d: string
  start: Pt
  end: Pt
  /** The cubic's four points, for sampling. */
  pts: [Pt, Pt, Pt, Pt]
  /** The arrowhead at the arriving end. */
  head: string
}

const at = (p: [Pt, Pt, Pt, Pt], t: number): Pt => {
  const u = 1 - t
  return {
    x: u * u * u * p[0].x + 3 * u * u * t * p[1].x + 3 * u * t * t * p[2].x + t * t * t * p[3].x,
    y: u * u * u * p[0].y + 3 * u * u * t * p[1].y + 3 * u * t * t * p[2].y + t * t * t * p[3].y,
  }
}
export const sampleBridge = (b: Pick<Bridge, 'pts'>, n = 40): Pt[] => Array.from({ length: n + 1 }, (_, i) => at(b.pts, i / n))

/**
 * A bridge from node A to node B as one smooth cubic: it leaves A along A's outward
 * direction and arrives at B along B's, so it never runs back through either ring,
 * and it ends in a small arrowhead pointing into B.
 */
export function bridgeCurve(a: Pt, aOut: Pt, b: Pt, bOut: Pt, nodeR: number, pull = 0.4): Bridge {
  const s = { x: a.x + aOut.x * (nodeR + 1), y: a.y + aOut.y * (nodeR + 1) }
  const e = { x: b.x + bOut.x * (nodeR + 2), y: b.y + bOut.y * (nodeR + 2) }
  const dist = Math.hypot(e.x - s.x, e.y - s.y)
  const d = Math.min(150, Math.max(34, dist * pull))
  const c1 = { x: s.x + aOut.x * d, y: s.y + aOut.y * d }
  const c2 = { x: e.x + bOut.x * d, y: e.y + bOut.y * d }
  const dir = { x: e.x - c2.x, y: e.y - c2.y }
  const len = Math.hypot(dir.x, dir.y) || 1
  const ux = dir.x / len
  const uy = dir.y / len
  const size = 5.5
  const l = { x: e.x - ux * size * 1.5 - uy * size * 0.8, y: e.y - uy * size * 1.5 + ux * size * 0.8 }
  const r = { x: e.x - ux * size * 1.5 + uy * size * 0.8, y: e.y - uy * size * 1.5 - ux * size * 0.8 }
  const pts: [Pt, Pt, Pt, Pt] = [s, c1, c2, e]
  return { d: 'M ' + s.x + ' ' + s.y + ' C ' + c1.x + ' ' + c1.y + ' ' + c2.x + ' ' + c2.y + ' ' + e.x + ' ' + e.y, start: s, end: e, pts, head: 'M ' + e.x + ' ' + e.y + ' L ' + l.x + ' ' + l.y + ' L ' + r.x + ' ' + r.y + ' Z' }
}
