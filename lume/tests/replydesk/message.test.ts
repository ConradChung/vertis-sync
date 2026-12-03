import { describe, expect, it } from 'vitest'
import { decidedMessage, draftMessage, type DraftView } from '@/lib/replydesk/message'

const BODY = 'Thanks for getting back to me, Sam.\n\nWe run *free* for a week on <your> doors & you count the hours yourself.\n\nWant me to send the details?'
const view: DraftView = { id: 7, kind: 'reply', step: null, body: BODY, name: 'Sam <Lee> & Co' }
const rich = (blocks: unknown[]) => (blocks as { type: string; elements?: { elements: { text: string }[] }[] }[]).filter((b) => b.type === 'rich_text').map((b) => b.elements![0].elements.map((e) => e.text).join(''))

describe('reply desk draft message', () => {
  it('title, the draft alone in rich_text with its paragraph breaks, then the buttons', () => {
    const m = draftMessage(view)
    expect(m.blocks.map((b) => (b as { type: string }).type)).toEqual(['context', 'rich_text', 'actions'])
    expect(rich(m.blocks)).toEqual([BODY])
    expect(rich(m.blocks)[0]).toContain('\n\n')
  })

  it('leaves mrkdwn characters literal', () => {
    expect(rich(draftMessage(view).blocks)[0]).toContain('*free* for a week on <your> doors & you')
    expect(JSON.stringify(draftMessage(view).blocks)).not.toContain('&amp;')
  })

  it('the notification text is one short line, never the draft, and safe in mrkdwn', () => {
    const m = draftMessage(view)
    expect(m.text).toBe('Draft reply to Sam &lt;Lee&gt; &amp; Co. Copy into LinkedIn, then press Sent.')
    expect(m.text).not.toContain('\n')
    expect(m.text).not.toContain('Thanks for getting back')
  })

  it('follow-ups and check-ins are formatted the same way', () => {
    for (const kind of ['followup', 'checkin'] as const) {
      const m = draftMessage({ ...view, kind, step: 1 })
      expect(rich(m.blocks)).toEqual([BODY])
      expect(m.text).not.toContain('Thanks for getting back')
    }
  })

  it('stays under the block length limit, splitting only between paragraphs', () => {
    const para = 'sentence here. '.repeat(60).trim()
    const body = Array.from({ length: 8 }, () => para).join('\n\n')
    const t = rich(draftMessage({ ...view, body }).blocks)
    expect(t.length).toBeGreaterThan(1)
    for (const c of t) expect(c.length).toBeLessThanOrEqual(2900)
    expect(t.join('\n\n')).toBe(body)
  })

  it('the decided version keeps the same draft blocks', () => {
    const live = draftMessage(view)
    for (const d of ['sent', 'redo', 'booked', 'not_interested'] as const) {
      const m = decidedMessage(view, d, 'U0OWNER')
      expect(m.blocks.slice(0, 2)).toEqual(live.blocks.slice(0, 2))
      expect(m.text).toBe(live.text)
      expect((m.blocks.at(-1) as { type: string }).type).toBe('context')
    }
  })
})
