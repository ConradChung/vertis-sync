// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'

vi.mock('@/lib/crm/client', () => ({}))
import { DotMatrixChart } from '@/components/ui/dot-matrix-chart'
import { Scoreboard, deltaOf } from '@/components/today/Scoreboard'
import type { Scoreboard as Board } from '@/lib/scoreboard/count'

afterEach(cleanup)

const count = (c: HTMLElement, state: string) => c.querySelectorAll(`[data-dot="${state}"]`).length

describe('DotMatrixChart', () => {
  it('draws one fixed grid; height in dots follows the value, the highlighted value is the accent', () => {
    const { container } = render(<DotMatrixChart values={[1, 2, 4]} highlight={2} rows={4} colsPerValue={1} gapCols={0} label="x" />)
    expect(container.querySelectorAll('circle')).toHaveLength(3 * 4)
    expect(count(container, 'on')).toBe(1 + 2) // values 1 and 2 → 1 and 2 dots of 4
    expect(count(container, 'hi')).toBe(4)
    expect(container.querySelectorAll('[data-dot="hi"][fill="var(--chart-point)"]')).toHaveLength(4)
  })

  it('shows the empty grid, all faint, when there is no data (never invented points)', () => {
    const { container } = render(<DotMatrixChart values={[]} rows={5} emptyColumns={10} label="none" />)
    expect(container.querySelectorAll('circle')).toHaveLength(50)
    expect(count(container, 'off')).toBe(50)
    expect(count(container, 'on') + count(container, 'hi')).toBe(0)
  })

  it('with some history the current span is lime even at zero (its base row); with none it is the empty muted grid', () => {
    const empty = render(<DotMatrixChart values={[0, 0]} rows={4} colsPerValue={2} gapCols={1} label="z" />).container
    expect(count(empty, 'on') + count(empty, 'hi')).toBe(0)
    cleanup()
    const zero = render(<DotMatrixChart values={[2, 0]} rows={4} colsPerValue={2} gapCols={1} label="z" />).container
    expect(count(zero, 'hi')).toBe(2) // the base row of the 2 columns of the last value
    expect(zero.querySelectorAll('[data-dot="hi"][fill="var(--chart-point)"]')).toHaveLength(2)
    cleanup()
    const past = render(<DotMatrixChart values={[3, 0]} rows={4} colsPerValue={1} gapCols={0} label="p" />).container
    expect(count(past, 'on')).toBe(4)
    expect(count(past, 'hi')).toBe(1)
    cleanup()
    const none = render(<DotMatrixChart values={[3, 0]} highlight={-1} rows={4} colsPerValue={1} gapCols={0} label="n" />).container
    expect(count(none, 'hi')).toBe(0)
    expect(none.querySelector('[data-dot="on"]')?.getAttribute('fill')).toBe('var(--fg-46)')
    cleanup()
    const tiny = render(<DotMatrixChart values={[1, 1000]} highlight={-1} rows={4} colsPerValue={1} gapCols={0} label="t" />).container
    expect(count(tiny, 'on')).toBe(1 + 4)
  })

  it('fades toward the edges and is described for screen readers', () => {
    const { container } = render(<DotMatrixChart values={[3, 3, 3, 3, 3, 3]} rows={2} colsPerValue={2} gapCols={0} label="Per week" />)
    expect(container.querySelector('svg')?.getAttribute('role')).toBe('img')
    expect(container.querySelector('svg')?.getAttribute('aria-label')).toBe('Per week')
    const op = [...container.querySelectorAll('circle')].map((c) => Number(c.getAttribute('fill-opacity')))
    expect(op[0]).toBeLessThan(op[Math.floor(op.length / 2)])
  })
})

describe('Scoreboard card', () => {
  const board = (history?: number[], prev_to_date?: number): Board => ({ week: { start: '2026-11-23', end: '2026-11-30', label: 'Nov 23 – Nov 29' }, counts: { conversations: 5, pilots_started: 0, pilots_paid: 0 }, top_objection: null, history, prev_to_date })

  it('deltaOf compares with the same point last week, and is null when there is no fair comparison', () => {
    expect(deltaOf(undefined, 4)).toBeNull()
    expect(deltaOf([], 4)).toBeNull()
    expect(deltaOf([0, 3])).toBeNull() // no same-point figure: never fall back to last week's full total
    expect(deltaOf([9, 0], 0)).toBeNull() // nothing last week by this point
    expect(deltaOf([3, 3], 3)).toBeNull()
    expect(deltaOf([9, 5], 4)).toBe(25) // last week's full total (9) is ignored
    expect(deltaOf([9, 0], 4)).toBe(-100) // genuinely none so far against 4 by this point
    expect(deltaOf([9, 3], 4)).toBe(-25)
  })

  it('wide: one figure per stat, the history chart on Conversations, the delta chip only with a comparison', () => {
    const { container, rerender } = render(<Scoreboard board={board([1, 2, 4, 5], 4)} wide />)
    expect(container.querySelector('[data-stat="conversations"]')?.textContent).toBe('5')
    // All three stats get a chart of the same shape, so the cards share one anatomy.
    expect(container.querySelectorAll('svg[role="img"]')).toHaveLength(3)
    expect(container.querySelector('[data-delta="up"]')?.textContent).toBe('25%')
    rerender(<Scoreboard board={board([1, 2, 4, 5], 0)} wide />)
    expect(container.querySelector('[data-delta]')).toBeNull()
    rerender(<Scoreboard board={board(undefined)} wide />)
    expect(container.querySelector('[data-delta]')).toBeNull()
    expect(container.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe('Conversations per week: no history yet')
    expect(container.querySelectorAll('[data-card="stat"] svg[role="img"]')).toHaveLength(3)
    expect(container.querySelectorAll('[data-dot="on"], [data-dot="hi"]')).toHaveLength(0)
  })

  it('the portal layout (not wide) draws no chart', () => {
    const { container } = render(<Scoreboard board={board([1, 2])} />)
    expect(container.querySelector('svg[role="img"]')).toBeNull()
  })
})
