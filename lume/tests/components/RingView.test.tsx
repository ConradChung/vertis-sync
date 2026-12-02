// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { labelLines, RingView } from '@/components/live/RingView'
import { RING_LAYOUT } from '@/lib/live/layout'
import { ringState } from '@/lib/live/replay'
import { RINGS } from '@/lib/live/rings'
import type { LiveItem, LiveRing } from '@/lib/live/types'

afterEach(cleanup)

const NOW = Date.parse('2026-12-02T12:00:00Z')
const def = RINGS.find((r) => r.id === 'signal')!
const ringOf = (items: LiveItem[], paused?: string): LiveRing => ({ id: 'signal', label: def.label, accent: def.accent, nodes: def.nodes, items, pulses: [], jobs: [], paused, empty: [] })
const items = (n: number): LiveItem[] => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, ring: 'signal', label: 'P' + i, path: [{ node: 'captured', at: NOW - (n - i) * 60_000 }] }))

const view = (ring: LiveRing, extra: Partial<React.ComponentProps<typeof RingView>> = {}) =>
  render(
    <svg>
      <RingView ring={ring} state={ringState(ring, NOW)} cx={100} cy={100} r={60} selected={null} onSelect={() => {}} caps={{ signal: { label: 'Signal pulls', spent: 0.11, cap: 29 } }} laps={[]} countdown="next run in 5 min" {...extra} />
    </svg>
  )

describe('RingView', () => {
  it('draws one dot per item up to the cap of 12 and says "+N" for the rest', () => {
    const { container } = view(ringOf(items(15)))
    const dots = [...container.querySelectorAll('g[style*="rotate"]')]
    expect(dots).toHaveLength(15)
    expect(dots.filter((d) => (d as HTMLElement).style.opacity === '1')).toHaveLength(12)
    expect(container.textContent).toContain('+3')
  })

  it('each node is a button with its count in its name; clicking selects it', () => {
    const onSelect = vi.fn()
    view(ringOf(items(2)), { onSelect })
    const node = screen.getByRole('button', { name: /Person captured, 2 here/ })
    fireEvent.click(node)
    expect(onSelect).toHaveBeenCalledWith('captured')
    // Nodes are in ring order for keyboard focus.
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('data-node'))).toEqual(def.nodes.map((n) => 'signal:' + n.id))
  })

  it('marks gates with a lock and caps with a gauge, and shows spent / cap on hover', () => {
    const { container } = view(ringOf([]))
    const titles = [...container.querySelectorAll('title')].map((t) => t.textContent)
    expect(titles).toContain('Waits for a person: Approve the card')
    expect(titles).toContain('Signal pulls: $0.11 of $29')
  })

  it('a paused ring is dimmed and says Paused; the countdown is shown', () => {
    const { container } = view(ringOf([], 'Email campaigns are paused'))
    expect(container.querySelector('g[data-ring="signal"]')?.getAttribute('opacity')).toBe('0.55')
    expect(container.textContent).toContain('Paused')
    expect(container.textContent).toContain('next run in 5 min')
  })

  it('each lap in progress is one lime pulse going once round', () => {
    const { container } = view(ringOf([]), { laps: ['signal:1', 'signal:2'] })
    expect([...container.querySelectorAll('g')].filter((g) => (g as unknown as HTMLElement).style.animation.includes('live-lap'))).toHaveLength(2)
  })

  it('shows dropped counts with the node that dropped them', () => {
    const dropped: LiveItem[] = [{ id: 'd1', ring: 'signal', label: 'D', path: [{ node: 'operator', at: NOW - 1000, drop: 'vendor' }] }]
    const { container } = view(ringOf(dropped))
    expect(container.textContent).toContain('−1')
  })
})

describe('labelLines', () => {
  it('breaks a long label at the space nearest its middle, and leaves short ones whole', () => {
    expect(labelLines('Referral or objection')).toEqual(['Referral or', 'objection'])
    expect(labelLines('Conversation')).toEqual(['Conversation'])
    expect(labelLines('Owner-operator check')).toEqual(['Owner-operator', 'check'])
  })
})

const empty = (id: LiveRing['id']): LiveRing => {
  const d = RINGS.find((r) => r.id === id)!
  return { id, label: d.label, accent: d.accent, nodes: d.nodes, items: [], pulses: [], jobs: [], empty: [] }
}
const full = (ring: LiveRing) => {
  const l = RING_LAYOUT[ring.id]
  return render(
    <svg>
      <RingView ring={ring} state={ringState(ring, NOW)} cx={l.cx} cy={l.cy} r={l.r} a0={l.a0} center={ring.id === 'pipeline'} selected={null} onSelect={() => {}} caps={{}} laps={[]} countdown="next run in 5 min" />
    </svg>
  )
}

describe('the polished look', () => {
  it('uses the owner full step names on every ring, never an abbreviation or a question mark', () => {
    for (const d of RINGS) {
      const { container, unmount } = full(empty(d.id))
      const text = container.textContent ?? ''
      for (const n of d.nodes) expect(text.replace(/\s+/g, ''), d.id + ':' + n.id).toContain(n.label.replace(/\s+/g, ''))
      expect(text).not.toContain('?')
      unmount()
    }
  })

  it('every label sits outside its own ring, on the node radial line, and left-side labels right-align', () => {
    for (const d of RINGS) {
      const l = RING_LAYOUT[d.id]
      const { container, unmount } = full(empty(d.id))
      const nodes = [...container.querySelectorAll('[data-node]')]
      expect(nodes).toHaveLength(d.nodes.length)
      for (const g of nodes) {
        const label = [...g.querySelectorAll('text')].find((t) => t.getAttribute('font-size') === '13')!
        const x = Number(label.getAttribute('x'))
        const y = Number(label.getAttribute('y'))
        const anchor = label.getAttribute('text-anchor')
        expect(Math.hypot(x - l.cx, y - l.cy), d.id).toBeGreaterThan(l.r)
        if (x < l.cx - 20) expect(anchor).toBe('end')
        if (x > l.cx + 20) expect(anchor).toBe('start')
      }
      unmount()
    }
  })

  it('strokes: rings 2px (2.5px for the pipeline), node circles 1.5px with items and a hairline when empty', () => {
    const calm = full(empty('signal'))
    const ringCircle = calm.container.querySelector('g[data-ring] > circle')!
    expect(ringCircle.getAttribute('stroke-width')).toBe('2')
    expect(ringCircle.getAttribute('stroke')).toBe('var(--live-ring)')
    calm.unmount()
    const c = full(empty('pipeline'))
    expect(c.container.querySelector('g[data-ring] > circle[fill="none"][stroke="var(--live-ring)"]')?.getAttribute('stroke-width')).toBe('2.5')
    c.unmount()

    const r = ringOf(items(2))
    const { container } = full(r)
    const nodeCircles = [...container.querySelectorAll('[data-node] > circle[fill="var(--background)"]')]
    expect(nodeCircles[1].getAttribute('stroke-width')).toBe('1.5') // Person captured holds 2 items
    expect(nodeCircles[1].getAttribute('stroke')).toBe('var(--orange)')
    expect(nodeCircles[0].getAttribute('stroke-width')).toBe('1')
    expect(nodeCircles[0].getAttribute('stroke')).toBe('var(--live-ring-calm)')
  })

  it('all node circles are the same size and every count is inside its circle', () => {
    const { container } = full(ringOf(items(3)))
    const radii = new Set([...container.querySelectorAll('[data-node] > circle[fill="var(--background)"]')].map((c) => c.getAttribute('r')))
    expect(radii.size).toBe(1)
    const counts = [...container.querySelectorAll('[data-node] text.tabular-nums')].filter((t) => /^\d+$/.test(t.textContent ?? ''))
    expect(counts).toHaveLength(def.nodes.length)
  })

  it('a node that holds items gets a faint halo; empty nodes and the paused ring get none', () => {
    const lit = full(ringOf(items(2)))
    expect(lit.container.querySelectorAll('[data-halo]')).toHaveLength(1)
    lit.unmount()
    const paused = full({ ...ringOf(items(2)), paused: 'Email campaigns are paused' })
    expect(paused.container.querySelectorAll('[data-halo]')).toHaveLength(0)
    expect(paused.container.innerHTML).not.toContain('live-blur')
  })

  it('glow is only ever on shapes, never on text, and is scaled by the theme variable', () => {
    const { container } = full({ ...ringOf(items(2)) })
    for (const t of container.querySelectorAll('text')) expect(t.getAttribute('filter')).toBeNull()
    const halo = container.querySelector('[data-halo]') as SVGElement
    expect(halo.getAttribute('filter')).toContain('live-blur')
    expect(halo.getAttribute('style')).toContain('var(--live-glow')
  })

  it('arcs between the node an item left and the node it is at are drawn in the loop accent at 2.5px', () => {
    const l = RING_LAYOUT.signal
    const r = ringOf([])
    const { container } = render(
      <svg>
        <RingView ring={r} state={ringState(r, NOW)} cx={l.cx} cy={l.cy} r={l.r} a0={l.a0} arcs={[{ from: 1, to: 2, count: 1 }]} selected={null} onSelect={() => {}} caps={{}} laps={[]} countdown="" />
      </svg>
    )
    const arc = container.querySelector('[data-arc="1>2"]')!
    expect(arc.getAttribute('stroke')).toBe('var(--orange)')
    expect(arc.getAttribute('stroke-width')).toBe('2.5')
  })

  it('a pulse is a lime head with a three-part soft trail and a halo, going once round', () => {
    const l = RING_LAYOUT.signal
    const r = empty('signal')
    const { container: c2 } = render(
      <svg>
        <RingView ring={r} state={ringState(r, NOW)} cx={l.cx} cy={l.cy} r={l.r} a0={l.a0} selected={null} onSelect={() => {}} caps={{}} laps={['signal:1']} countdown="" />
      </svg>
    )
    const lap = [...c2.querySelectorAll('g')].find((g) => (g as unknown as HTMLElement).style.animation.includes('live-lap'))!
    expect(lap.querySelectorAll('path[filter]')).toHaveLength(3)
    expect(lap.querySelectorAll('circle')).toHaveLength(2)
    expect(lap.querySelector('circle:last-child')?.getAttribute('fill')).toBe('var(--chart-point)')
  })

  it('a dot that just arrived blooms; the bloom fades once', () => {
    const l = RING_LAYOUT.signal
    const r = ringOf(items(1))
    const { container } = render(
      <svg>
        <RingView ring={r} state={ringState(r, NOW)} cx={l.cx} cy={l.cy} r={l.r} a0={l.a0} blooms={['p0:' + (NOW - 60_000)]} selected={null} onSelect={() => {}} caps={{}} laps={[]} countdown="" />
      </svg>
    )
    expect(container.querySelectorAll('.live-bloom')).toHaveLength(1)
  })

  it('the centre ring has a very faint lime ambient halo', () => {
    const { container } = full(empty('pipeline'))
    const halo = container.querySelector('circle[filter="url(#live-blur-8)"]')!
    expect(halo.getAttribute('stroke')).toBe('var(--chart-point)')
    expect(halo.getAttribute('style')).toContain('0.1')
  })
})
