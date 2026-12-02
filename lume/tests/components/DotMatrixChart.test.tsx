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

  it('an all-zero history is the empty grid too, and a non-zero value is at least one dot', () => {
    const zero = render(<DotMatrixChart values={[0, 0]} rows={4} label="z" />).container
    expect(count(zero, 'on') + count(zero, 'hi')).toBe(0)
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
  const board = (history?: number[]): Board => ({ week: { start: '2026-11-23', end: '2026-11-30', label: 'Nov 23 – Nov 29' }, counts: { conversations: 5, pilots_started: 0, pilots_paid: 0 }, top_objection: null, history })

  it('deltaOf is only a real comparison against a non-zero last week', () => {
    expect(deltaOf(undefined)).toBeNull()
    expect(deltaOf([4])).toBeNull()
    expect(deltaOf([0, 3])).toBeNull()
    expect(deltaOf([3, 3])).toBeNull()
    expect(deltaOf([4, 5])).toBe(25)
    expect(deltaOf([4, 3])).toBe(-25)
  })

  it('wide: one figure per stat, the history chart on Conversations, the delta chip only with a comparison', () => {
    const { container, rerender } = render(<Scoreboard board={board([1, 2, 4, 5])} wide />)
    expect(container.querySelector('[data-stat="conversations"]')?.textContent).toBe('5')
    expect(container.querySelectorAll('svg[role="img"]')).toHaveLength(1)
    expect(container.querySelector('[data-delta="up"]')?.textContent).toBe('25%')
    rerender(<Scoreboard board={board(undefined)} wide />)
    expect(container.querySelector('[data-delta]')).toBeNull()
    expect(container.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe('Conversations per week: no history yet')
    expect(container.querySelectorAll('[data-dot="on"], [data-dot="hi"]')).toHaveLength(0)
  })

  it('the portal layout (not wide) draws no chart', () => {
    const { container } = render(<Scoreboard board={board([1, 2])} />)
    expect(container.querySelector('svg[role="img"]')).toBeNull()
  })
})
