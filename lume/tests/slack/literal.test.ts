import { describe, expect, it } from 'vitest'
import { chunkParagraphs, labelledLiteral, literalBlocks, oneLineText } from '@/lib/slack/literal'
import { codeBlock } from '@/lib/slack/signalCard'

describe('literal Slack text', () => {
  it('one block for a short multi-paragraph text, breaks intact', () => {
    const t = 'One.\n\nTwo\nlines.\n\nThree.'
    const b = literalBlocks(t)
    expect(b).toHaveLength(1)
    expect(b[0]).toEqual({ type: 'rich_text', elements: [{ type: 'rich_text_section', elements: [{ type: 'text', text: t }] }] })
  })
  it('normalises CRLF and blank lines with spaces; empty text gives no block', () => {
    expect(chunkParagraphs('A\r\n\r\nB\n \nC')).toEqual(['A\n\nB\n\nC'])
    expect(literalBlocks('  \n ')).toEqual([])
  })
  it('splits an over-long paragraph at spaces, never past the limit', () => {
    const c = chunkParagraphs('word '.repeat(2000), 1000)
    expect(c.length).toBeGreaterThan(5)
    for (const x of c) expect(x.length).toBeLessThanOrEqual(1000)
    expect(c.join(' ').replace(/\s+/g, ' ')).toBe('word '.repeat(2000).trim())
  })
  it('labelled block: bold label, newline, text', () => {
    expect(labelledLiteral('First comment', 'x <y>')).toEqual({
      type: 'rich_text',
      elements: [{ type: 'rich_text_section', elements: [{ type: 'text', text: 'First comment', style: { bold: true } }, { type: 'text', text: '\nx <y>' }] }],
    })
  })
  it('one-line text collapses whitespace and clips', () => {
    expect(oneLineText('a\n\nb  c')).toBe('a b c')
    expect(oneLineText('x'.repeat(300))).toHaveLength(200)
  })
  it('signal-card code blocks stay under 3,000 even when escaping grows them', () => {
    const out = codeBlock('A&B<>\n\n'.repeat(1000))
    expect(out.length).toBeLessThanOrEqual(2900)
    expect(out).not.toMatch(/&(a(m(p)?)?|l(t)?|g(t)?)?```$/)
    expect(codeBlock('one\n\ntwo')).toBe('```one\n\ntwo```')
  })
})
