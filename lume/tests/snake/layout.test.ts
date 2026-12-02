import { describe, expect, it } from 'vitest'
import { layoutSnake, perRowFor, progressIndex, progressedLength, ROW_PITCH } from '@/lib/snake/layout'

const W = 1000

describe('perRowFor', () => {
  it('5 on desktop, 4 on narrow desktop, 2 on a phone', () => {
    expect(perRowFor(1100)).toBe(5)
    expect(perRowFor(820)).toBe(5)
    expect(perRowFor(700)).toBe(4)
    expect(perRowFor(520)).toBe(4)
    expect(perRowFor(358)).toBe(2)
  })
})

describe('layoutSnake: which slot each step lands in', () => {
  for (const p of [2, 4, 5]) {
    it(`1 to 12 steps at ${p} per row: rows alternate direction, columns follow the direction of travel`, () => {
      for (let n = 1; n <= 12; n++) {
        const l = layoutSnake({ count: n, perRow: p, width: W })
        expect(l.slots).toHaveLength(n)
        expect(l.rows).toBe(Math.ceil(n / p))
        l.slots.forEach((s, i) => {
          const row = Math.floor(i / p)
          const k = i % p
          expect(s.row).toBe(row)
          expect(s.dir).toBe(row % 2 === 0 ? 1 : -1)
          // Even rows fill from the left, odd rows from the right; a short last row keeps its slots on the grid.
          expect(s.col).toBe(row % 2 === 0 ? k : p - 1 - k)
          expect(s.y).toBe(row * ROW_PITCH + 9)
        })
        // No two steps share a slot.
        expect(new Set(l.slots.map((s) => `${s.row}:${s.col}`)).size).toBe(n)
      }
    })
  }

  it('a short last row sits at the start of its direction of travel', () => {
    // 7 steps at 5 per row: row 1 is right to left, so its two steps take the two rightmost columns.
    const l = layoutSnake({ count: 7, perRow: 5, width: W })
    expect(l.slots.slice(5).map((s) => s.col)).toEqual([4, 3])
    // 11 steps at 5 per row: row 2 is left to right, so its single step takes the leftmost column.
    expect(layoutSnake({ count: 11, perRow: 5, width: W }).slots[10].col).toBe(0)
  })

  it('every slot has the same width (width / perRow) so rows line up', () => {
    const l = layoutSnake({ count: 9, perRow: 4, width: 800 })
    expect(l.slotW).toBe(200)
    const lefts = l.slots.map((s) => s.col * l.slotW)
    expect(lefts.every((x) => x % 200 === 0)).toBe(true)
  })

  it('the U-turn radius is half the row pitch, and the line lands on the next row first node', () => {
    const l = layoutSnake({ count: 7, perRow: 5, width: W })
    expect(l.radius).toBe(ROW_PITCH / 2)
    // First node of row 1 is the rightmost slot, R in from the right edge: exactly where the right turn ends.
    expect(l.slots[5].x).toBe(W - l.radius)
    // First node of row 2 is the leftmost slot, R in from the left edge.
    expect(layoutSnake({ count: 11, perRow: 5, width: W }).slots[10].x).toBe(l.radius)
    // Two half circles in the path for 11 steps, one for 7.
    expect((l.path.match(/ A /g) ?? []).length).toBe(1)
    expect((layoutSnake({ count: 11, perRow: 5, width: W }).path.match(/ A /g) ?? []).length).toBe(2)
  })

  it('the radius never exceeds half a slot (a very narrow container)', () => {
    expect(layoutSnake({ count: 4, perRow: 2, width: 100 }).radius).toBe(25)
  })

  it('no steps: an empty path', () => {
    const l = layoutSnake({ count: 0, perRow: 5, width: W })
    expect(l.path).toBe('')
    expect(l.total).toBe(0)
    expect(l.rows).toBe(1)
  })
})

describe('path length and progressed length', () => {
  it('node offsets along a single row are the horizontal distances', () => {
    const l = layoutSnake({ count: 5, perRow: 5, width: W })
    expect(l.offsets).toEqual([0, 200, 400, 600, 800])
    expect(l.total).toBe(800)
  })

  it('across a turn the offset adds the run to the edge, the half circle and the run back', () => {
    const l = layoutSnake({ count: 7, perRow: 5, width: W })
    const R = l.radius
    const lastX = l.slots[4].x
    // From node 4 to the turn (W - R), half a circle, then the first node of row 1 sits at the turn.
    expect(l.offsets[5]).toBeCloseTo(l.offsets[4] + (W - R - lastX) + Math.PI * R, 6)
    expect(l.offsets[6]).toBeCloseTo(l.offsets[5] + 200, 6)
    expect(l.total).toBe(l.offsets[6])
  })

  it('the lit length for each current index is that node offset (clamped), 0 for none', () => {
    const l = layoutSnake({ count: 8, perRow: 4, width: 800 })
    for (let i = 0; i < 8; i++) expect(progressedLength(l, i)).toBe(l.offsets[i])
    expect(progressedLength(l, -1)).toBe(0)
    expect(progressedLength(l, 99)).toBe(l.total)
    // Strictly increasing: advancing the current step always extends the lit line.
    for (let i = 1; i < 8; i++) expect(progressedLength(l, i)).toBeGreaterThan(progressedLength(l, i - 1))
  })

  it('progressIndex: the current step, else the last step that is not upcoming, else none', () => {
    expect(progressIndex(['done', 'done', 'current', 'upcoming'])).toBe(2)
    expect(progressIndex(['done', 'done', 'done'])).toBe(2)
    expect(progressIndex(['done', 'failed', 'upcoming'])).toBe(1)
    expect(progressIndex(['done', 'skipped', 'upcoming', 'upcoming'])).toBe(1)
    expect(progressIndex(['done', 'current', 'current', 'upcoming'])).toBe(2)
    expect(progressIndex(['upcoming', 'upcoming'])).toBe(-1)
    expect(progressIndex([])).toBe(-1)
  })
})
