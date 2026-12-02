// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { Dot, SOURCE_LABEL_TONE, SOURCE_TONE, StageGlyph, StatusGlyph, stageMark } from '@/components/ui/marks'
import { NavBadge } from '@/components/shell/NavBadge'
import { StageBadge } from '@/components/crm/parts'

afterEach(cleanup)

describe('accent marks (one meaning per colour)', () => {
  it('signal sources: Post comments indigo, Hiring yellow, Influencers orange, Reddit slate', () => {
    expect(SOURCE_TONE).toEqual({ comment: 'indigo', hiring: 'yellow', influencer: 'orange', reddit: 'slate' })
    expect(SOURCE_LABEL_TONE).toEqual({ 'Post comment': 'indigo', Hiring: 'yellow', 'Influencer reaction': 'orange', Reddit: 'slate' })
  })

  it('pipeline stages: not started grey, in progress yellow, waiting/planned orange, won/paid indigo, lost grey, bounced red', () => {
    const tone = (s: string) => stageMark(s).tone
    expect(tone('Contacted')).toBe('grey')
    for (const s of ['Replied', 'Interested', 'Conversation', 'Pilot']) expect(tone(s)).toBe('yellow')
    for (const s of ['Meeting booked', 'Demo']) expect(tone(s)).toBe('orange')
    for (const s of ['Won', 'Paid']) expect(tone(s)).toBe('indigo')
    for (const s of ['Lost', 'Not now']) expect(tone(s)).toBe('grey')
    expect(tone('Bounced')).toBe('red')
    expect(tone('Something else')).toBe('grey')
  })

  it('signal status glyphs: new grey, working yellow, replied indigo, dropped grey', () => {
    const t = (s: 'new' | 'working' | 'replied' | 'dropped') => render(<StatusGlyph status={s} />).container.querySelector('svg')?.getAttribute('data-tone')
    expect([t('new'), t('working'), t('replied'), t('dropped')]).toEqual(['grey', 'yellow', 'indigo', 'grey'])
  })

  it('a mark is a small glyph or dot in a text colour, never a fill', () => {
    const { container } = render(
      <>
        <Dot tone="green" />
        <StageGlyph stage="Won" />
      </>
    )
    expect(container.querySelector('span')?.className).toContain('text-green')
    expect(container.querySelector('span')?.className).toContain('size-1.5')
    expect(container.querySelector('svg')?.getAttribute('class')).toContain('text-indigo')
    expect(container.innerHTML).not.toMatch(/bg-(green|indigo|yellow|orange|red|slate)\b(?!.*bg-current)/)
  })

  it('stage chips and the Replies count are neutral chips with a mark, not tinted fills', () => {
    const { container } = render(
      <>
        <StageBadge stage="Paid" />
        <NavBadge count={3} />
      </>
    )
    expect(container.querySelector('svg[data-tone="indigo"]')).toBeTruthy()
    expect(container.querySelector('[data-nav-badge] [data-tone="orange"]')).toBeTruthy()
    expect(container.innerHTML).not.toMatch(/bg-(green|amber|red|orange)\/\d/)
  })
})
