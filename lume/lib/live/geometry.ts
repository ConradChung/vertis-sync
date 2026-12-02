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
