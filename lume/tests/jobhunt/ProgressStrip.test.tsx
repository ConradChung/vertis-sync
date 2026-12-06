// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { ProgressStrip, spendLine } from '@/components/jobhunt/ProgressStrip'
import { SUMMARY, series } from './ui-fixtures'
import type { SummaryResponse } from '@/lib/jobhunt/contract'

afterEach(cleanup)

const cards = () => [...document.querySelectorAll('[data-card="stat"]')] as HTMLElement[]
const dots = (card: HTMLElement, state: string) => card.querySelectorAll(`[data-dot="${state}"]`).length

describe('the six-card progress strip', () => {
  it('draws six uniform cards in the contract order with the labels', () => {
    render(<ProgressStrip summary={SUMMARY} />)
    expect(cards().map((c) => c.getAttribute('data-metric'))).toEqual(['ready_to_send', 'contacted', 'replied', 'applied', 'interviewing', 'roles_added'])
    expect(cards().map((c) => c.querySelector('dt')!.textContent)).toEqual(['Ready to send', 'Contacted', 'Replied', 'Applied', 'Interviewing', 'Roles added'])
    expect(cards().map((c) => c.querySelector('dd')!.textContent)).toEqual(['10', '11', '12', '13', '14', '15'])
  })

  it('every card has the same slots and classes, so heights and positions match', () => {
    render(<ProgressStrip summary={SUMMARY} />)
    const shape = (c: HTMLElement) => [c.className, [...c.children].map((e) => e.tagName)].join('|')
    expect(new Set(cards().map(shape)).size).toBe(1)
    // The detail row is reserved even when empty.
    expect(cards().every((c) => c.querySelector('[data-detail]'))).toBe(true)
  })

  it('shows the one-line detail only where the stat has one', () => {
    render(<ProgressStrip summary={SUMMARY} />)
    expect(cards().map((c) => c.querySelector('[data-detail]')!.textContent)).toEqual(['T1 55 · T2 16 · T3 0', '', '', '', '', ''])
  })

  it('a filled series lights dots (the current span lime); an empty series is the grey grid', () => {
    render(<ProgressStrip summary={SUMMARY} />)
    const [filled, empty] = cards()
    expect(dots(filled, 'on') + dots(filled, 'hi')).toBeGreaterThan(0)
    expect(dots(filled, 'hi')).toBeGreaterThan(0)
    expect(dots(empty, 'on') + dots(empty, 'hi')).toBe(0)
    expect(dots(empty, 'off')).toBeGreaterThan(0)
    expect(empty.querySelector('svg')!.getAttribute('aria-label')).toBe('Contacted per day: no history yet')
    expect(filled.querySelector('svg')!.getAttribute('aria-label')).toBe('Ready to send per day, last 6 days')
  })

  it('a series of all zeros draws no lit dots either', () => {
    const zero: SummaryResponse = { ...SUMMARY, stats: SUMMARY.stats.map((s) => ({ ...s, series: series([0, 0, 0]) })) }
    render(<ProgressStrip summary={zero} />)
    expect(cards().every((c) => dots(c, 'on') + dots(c, 'hi') === 0)).toBe(true)
  })

  it('while loading, the same six cards show a dash and the empty grid', () => {
    render(<ProgressStrip summary={undefined} />)
    expect(cards()).toHaveLength(6)
    expect(cards().map((c) => c.querySelector('dd')!.textContent)).toEqual(['–', '–', '–', '–', '–', '–'])
    expect(cards().every((c) => dots(c, 'hi') === 0)).toBe(true)
  })

  it('spend is one quiet line in the section header, not a card', () => {
    render(<ProgressStrip summary={SUMMARY} />)
    expect(document.querySelector('[data-spend]')!.textContent).toBe('Spend $14.33 · Exa $7.75 · Claude $6.58')
    expect(cards()).toHaveLength(6)
    expect(spendLine(null)).toBeNull()
  })
})
