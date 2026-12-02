// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { labelLines, RingView } from '@/components/live/RingView'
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
      <RingView ring={ring} state={ringState(ring, NOW)} cx={100} cy={100} r={60} small selected={null} onSelect={() => {}} caps={{ signal: { label: 'Signal pulls', spent: 0.11, cap: 29 } }} laps={[]} countdown="next run in 5 min" {...extra} />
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
    expect(container.querySelector('g[data-ring="signal"]')?.getAttribute('opacity')).toBe('0.5')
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
