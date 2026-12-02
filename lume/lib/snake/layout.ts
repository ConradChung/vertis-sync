/**
 * Snake timeline layout (pure). Steps sit on one continuous line: left to
 * right on the first row, a rounded U-turn at the right edge, right to left on
 * the second, and so on. Every step has an identical slot; a short last row
 * keeps its slots aligned to the grid in its direction of travel.
 *
 * Geometry (px): the line runs at `nodeY` inside each row; rows are `pitch`
 * apart; a U-turn is a half circle of radius `pitch / 2` (half the row gap),
 * clamped so it always fits inside a slot. A node sits `R` in from the slot's
 * leading edge, so the arc that leaves one row lands exactly on the first node
 * of the next.
 */
export const ROW_PITCH = 68
export const NODE_Y = 9
export const SLOT_H = 64

export type SnakeState = 'done' | 'current' | 'upcoming' | 'skipped' | 'failed'

export type SnakeSlot = {
  index: number
  row: number
  /** The visual column (0 = leftmost), which runs against the reading direction on odd rows. */
  col: number
  /** +1 on even rows (left to right), -1 on odd rows. */
  dir: 1 | -1
  /** Node centre. */
  x: number
  y: number
}

export type SnakeLayout = {
  slots: SnakeSlot[]
  perRow: number
  rows: number
  slotW: number
  /** U-turn radius. */
  radius: number
  /** SVG path data for the whole line (node 0 centre to the last node centre). */
  path: string
  /** Distance along the path from node 0 to each node. */
  offsets: number[]
  /** Length of the whole path. */
  total: number
  height: number
}

/** Steps per row by container width: 5 on desktop, 4 on narrow desktop, 2 on a phone. */
export function perRowFor(width: number): number {
  if (width >= 820) return 5
  if (width >= 520) return 4
  return 2
}

export function layoutSnake({ count, perRow, width, pitch = ROW_PITCH, nodeY = NODE_Y }: { count: number; perRow: number; width: number; pitch?: number; nodeY?: number }): SnakeLayout {
  const p = Math.max(1, Math.floor(perRow))
  const n = Math.max(0, Math.floor(count))
  const slotW = width / p
  const radius = Math.min(pitch / 2, slotW / 2)
  const rows = Math.max(1, Math.ceil(n / p))

  const slots: SnakeSlot[] = []
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / p)
    const k = i % p
    const dir: 1 | -1 = row % 2 === 0 ? 1 : -1
    const col = dir === 1 ? k : p - 1 - k
    const x = dir === 1 ? col * slotW + radius : (col + 1) * slotW - radius
    slots.push({ index: i, row, col, dir, x, y: row * pitch + nodeY })
  }

  const offsets: number[] = []
  let d = ''
  if (n > 0) {
    d = `M ${slots[0].x} ${slots[0].y}`
    offsets.push(0)
    const turnX = (dir: 1 | -1) => (dir === 1 ? width - radius : radius)
    for (let i = 1; i < n; i++) {
      const a = slots[i - 1]
      const b = slots[i]
      if (b.row === a.row) {
        offsets.push(offsets[i - 1] + Math.abs(b.x - a.x))
      } else {
        const tx = turnX(a.dir)
        // Along the row to the turn, round the half circle, and land on the next row's first node.
        offsets.push(offsets[i - 1] + Math.abs(tx - a.x) + Math.PI * radius + Math.abs(b.x - tx))
        d += ` H ${tx} A ${radius} ${radius} 0 0 ${a.dir === 1 ? 1 : 0} ${tx} ${a.y + 2 * radius}`
        if (b.x !== tx) d += ` H ${b.x}`
      }
    }
    const last = slots[n - 1]
    d += ` H ${last.x}`
  }
  const total = offsets.length ? offsets[offsets.length - 1] : 0
  return { slots, perRow: p, rows, slotW, radius, path: d, offsets, total, height: (rows - 1) * pitch + SLOT_H }
}

/**
 * How far the line is lit: up to and including the current step. With no
 * current step it runs to the last step that is not upcoming (all done = the
 * whole line); with nothing started it is -1 (nothing lit).
 */
export function progressIndex(states: readonly SnakeState[]): number {
  // With several current steps (a run waiting on you while another part runs) the line lights to the last of them.
  const cur = states.lastIndexOf('current')
  if (cur >= 0) return cur
  for (let i = states.length - 1; i >= 0; i--) if (states[i] !== 'upcoming') return i
  return -1
}

/** Length of the lit part of the path for a progress index (0 for -1). */
export function progressedLength(layout: Pick<SnakeLayout, 'offsets'>, index: number): number {
  if (index < 0 || layout.offsets.length === 0) return 0
  return layout.offsets[Math.min(index, layout.offsets.length - 1)]
}
