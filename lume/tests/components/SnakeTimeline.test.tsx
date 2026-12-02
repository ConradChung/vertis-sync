// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }))

import { SnakeTimeline, stepLabel, type SnakeStep } from '@/components/ui/snake-timeline'
import { StepGlyph } from '@/components/ui/marks'
import { layoutSnake, progressedLength } from '@/lib/snake/layout'

afterEach(cleanup)

const steps = (n: number, current = 2): SnakeStep[] =>
  Array.from({ length: n }, (_, i) => ({ id: `s${i}`, title: `Step ${i + 1}`, meta: `Nov ${i + 1}`, state: i < current ? 'done' : i === current ? 'current' : 'upcoming' }))

describe('state-to-mark mapping', () => {
  const tone = (state: 'done' | 'current' | 'upcoming' | 'skipped' | 'failed') => render(<StepGlyph state={state} />).container.firstElementChild
  it('done indigo check, current lime ring with a filled centre, upcoming grey dashed, skipped grey slashed, failed red', () => {
    expect(tone('done')?.getAttribute('data-tone')).toBe('indigo')
    expect(tone('upcoming')?.getAttribute('data-tone')).toBe('grey')
    expect(tone('skipped')?.getAttribute('data-tone')).toBe('grey')
    expect(tone('failed')?.getAttribute('data-tone')).toBe('red')
    const cur = tone('current')!
    expect(cur.getAttribute('data-tone')).toBe('lime')
    expect(cur.querySelectorAll('circle')).toHaveLength(2)
    expect(cur.querySelector('circle[fill="currentColor"]')).toBeTruthy()
    expect(cur.querySelector('circle[stroke="currentColor"]')).toBeTruthy()
  })
  it('the glyphs differ per state (check, dashed, slashed, alert)', () => {
    const cls = (s: 'done' | 'upcoming' | 'skipped' | 'failed') => tone(s)?.getAttribute('class')
    expect(new Set([cls('done'), cls('upcoming'), cls('skipped'), cls('failed')]).size).toBe(4)
  })
})

describe('SnakeTimeline', () => {
  it('is an ordered list in step order with the state in each accessible name', () => {
    render(<SnakeTimeline label="Roadmap" steps={steps(4, 1)} width={800} perRow={2} />)
    const list = screen.getByRole('list', { name: 'Roadmap' })
    const items = within(list).getAllByRole('listitem')
    expect(list.tagName).toBe('OL')
    expect(items.map((li) => li.querySelector('[aria-label]')?.getAttribute('aria-label'))).toEqual([
      'Step 1, done, Nov 1',
      'Step 2, current, Nov 2',
      'Step 3, upcoming, Nov 3',
      'Step 4, upcoming, Nov 4',
    ])
    expect(stepLabel({ title: 'A', state: 'failed' })).toBe('A, failed')
  })

  it('DOM and focus order follow the steps, not the visual snake (odd rows run right to left)', () => {
    const onSelect = vi.fn()
    render(<SnakeTimeline label="x" width={600} perRow={3} steps={steps(6, 3).map((s) => ({ ...s, onSelect }))} />)
    const buttons = screen.getAllByRole('button')
    expect(buttons.map((b) => b.getAttribute('data-step'))).toEqual(['s0', 's1', 's2', 's3', 's4', 's5'])
    // Visual columns of row 1 are reversed, but the order of the DOM (= tab order) is not.
    const cols = screen.getAllByRole('listitem').map((li) => Number(li.getAttribute('data-col')))
    expect(cols).toEqual([0, 1, 2, 2, 1, 0])
    // No positive tabindex anywhere (native order).
    expect(document.querySelectorAll('[tabindex]:not([tabindex="0"]):not([tabindex="-1"])')).toHaveLength(0)
  })

  it('places each slot by the layout maths (percent left/width, row pitch top)', () => {
    render(<SnakeTimeline label="x" width={800} perRow={4} steps={steps(6)} />)
    const li = screen.getAllByRole('listitem')
    expect(li[0].getAttribute('style')).toContain('left: 0%')
    expect(li[0].getAttribute('style')).toContain('width: 25%')
    expect(li[4].getAttribute('style')).toContain('left: 75%')
    expect(li[4].getAttribute('style')).toContain('top: 68px')
  })

  it('titles and meta are one line, truncated, with a title tooltip', () => {
    const long = 'A very long step title that cannot fit a slot'
    render(<SnakeTimeline label="x" width={400} perRow={2} steps={[{ title: long, meta: 'A long meta line too', state: 'current' }]} />)
    const t = document.querySelector('[data-title]')!
    expect(t.className).toContain('truncate')
    expect(t.getAttribute('title')).toBe(long)
    const m = document.querySelector('[data-meta]')!
    expect(m.className).toContain('truncate')
    expect(m.getAttribute('title')).toBe('A long meta line too')
  })

  it('draws one 1.5px path behind the nodes; the lit part ends at the current step and no effects are used', () => {
    const st = steps(8, 5)
    const { container } = render(<SnakeTimeline label="x" width={800} perRow={4} steps={st} />)
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('aria-hidden')).toBe('true')
    const paths = svg.querySelectorAll('path')
    expect(paths).toHaveLength(2)
    expect(paths[0].getAttribute('stroke-width')).toBe('1.5')
    expect(paths[0].getAttribute('d')).toBe(paths[1].getAttribute('d'))
    expect(paths[1].getAttribute('stroke')).toBe('var(--chart-point)')
    const l = layoutSnake({ count: 8, perRow: 4, width: 800 })
    expect(Number(paths[1].getAttribute('data-lit'))).toBeCloseTo(progressedLength(l, 5), 6)
    expect(svg.innerHTML).not.toMatch(/gradient|filter|shadow/i)
    // The lit line extends over about 300ms when the current step moves.
    expect(paths[1].getAttribute('style')).toContain('300ms')
  })

  it('the lit length grows as the current step advances, and nothing is lit before the first step', () => {
    const lit = (current: number) => {
      const { container, unmount } = render(<SnakeTimeline label="x" width={800} perRow={4} steps={steps(8, current)} />)
      const v = Number(container.querySelector('path[data-lit]')?.getAttribute('data-lit') ?? 0)
      unmount()
      return v
    }
    const values = [0, 1, 2, 3, 4, 5, 6, 7].map(lit)
    for (let i = 2; i < values.length; i++) expect(values[i]).toBeGreaterThan(values[i - 1])
    const none = render(<SnakeTimeline label="x" width={800} perRow={4} steps={steps(3, -1).map((s) => ({ ...s, state: 'upcoming' as const }))} />)
    expect(none.container.querySelector('path[data-lit]')).toBeNull()
  })

  it('steps are buttons, links or plain items; selected is marked current-step and clicks call the handler', () => {
    const onSelect = vi.fn()
    render(
      <SnakeTimeline
        label="x"
        width={600}
        perRow={3}
        selectedId="b"
        steps={[
          { id: 'a', title: 'A', state: 'done', href: '/a' },
          { id: 'b', title: 'B', state: 'upcoming', onSelect },
          { id: 'c', title: 'C', state: 'upcoming' },
        ]}
      />
    )
    expect(screen.getByRole('link', { name: /A, done/ }).getAttribute('href')).toBe('/a')
    const b = screen.getByRole('button', { name: /B, upcoming/ })
    expect(b.getAttribute('aria-current')).toBe('step')
    fireEvent.click(b)
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('group', { name: /C, upcoming/ })).toBeTruthy()
  })

  it('a single row is the same component with no U-turn', () => {
    const { container } = render(<SnakeTimeline label="x" width={900} steps={steps(5, 2)} />)
    expect(container.querySelector('[data-rows="1"]')).toBeTruthy()
    expect(container.querySelector('path')?.getAttribute('d')).not.toContain(' A ')
  })
})
