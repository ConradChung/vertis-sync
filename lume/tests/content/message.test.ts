import { describe, expect, it } from 'vitest'
import { buildContentMessage, CONTENT_ACTION_IDS, contextLine } from '@/lib/content/message'
import { matchPosts, similarity } from '@/lib/content/match'
import { parseInteraction } from '@/lib/slack/payloads'
import { GOOD_BODY } from './fixtures'

const draft = { id: 42, slot: 'proof' as const, variant: null, formula: 'F7', body: GOOD_BODY, first_comment: 'How it works: kaspen.ai', char_count: 1002, fact_ids: [7, 1], status: 'accepted' }

const richTexts = (blocks: unknown[]) => (blocks as { type: string; elements?: { elements: { text: string }[] }[] }[]).filter((b) => b.type === 'rich_text').map((b) => b.elements![0].elements.map((e) => e.text).join(''))

describe('Slack message shape', () => {
  const at = '2026-12-03T14:30:00Z'
  it('header, the draft alone and literal, divider, context, first comment on its own, then Redo / Skip', () => {
    const m = buildContentMessage({ ...draft, created_at: at })
    expect(m.blocks.map((b) => b.type)).toEqual(['section', 'rich_text', 'divider', 'context', 'rich_text', 'actions'])
    expect(m.blocks[0]).toEqual({ type: 'section', text: { type: 'mrkdwn', text: '*LinkedIn draft · Thu Dec 3 · Proof*' } })
    expect(richTexts(m.blocks)[0]).toBe(GOOD_BODY)
    expect(m.blocks[3]).toEqual({ type: 'context', elements: [{ type: 'mrkdwn', text: 'Proof · F7 · 1,002 chars · facts #7, #1' }] })
    expect(m.blocks[4]).toEqual({
      type: 'rich_text',
      elements: [{ type: 'rich_text_section', elements: [{ type: 'text', text: 'First comment', style: { bold: true } }, { type: 'text', text: '\nHow it works: kaspen.ai' }] }],
    })
    expect(m.blocks[5]).toEqual({
      type: 'actions',
      elements: [
        { type: 'button', action_id: 'content_redo', text: { type: 'plain_text', text: 'Redo' }, value: '42' },
        { type: 'button', action_id: 'content_skip', text: { type: 'plain_text', text: 'Skip' }, value: '42' },
      ],
    })
  })

  it('keeps the paragraph breaks of a multi-paragraph body', () => {
    expect(GOOD_BODY).toContain('\n\n')
    const m = buildContentMessage(draft)
    expect(richTexts(m.blocks).slice(0, -1).join('\n\n')).toBe(GOOD_BODY)
    expect(richTexts(m.blocks)[0]).toContain('\n\n')
    // never a section for the draft (a section flattened the breaks)
    expect(JSON.stringify(m.blocks.filter((b) => b.type === 'section'))).not.toContain(GOOD_BODY.slice(0, 40))
  })

  it('leaves * _ < > & literal (no mrkdwn, nothing escaped)', () => {
    const body = 'Rates *doubled* and _fell_ <!channel> <https://x.io|click> A&B > C.\n\nSecond `one`.'
    const m = buildContentMessage({ ...draft, body, first_comment: 'See <b>this</b> & *that*' })
    const t = richTexts(m.blocks)
    expect(t[0]).toBe(body)
    expect(t[1]).toBe('First comment\nSee <b>this</b> & *that*')
    expect(JSON.stringify(m.blocks.slice(1, 3))).not.toContain('&amp;')
  })

  it('the notification text is a one-line summary, not the draft', () => {
    const m = buildContentMessage({ ...draft, created_at: at })
    expect(m.text).toBe('LinkedIn draft · Thu Dec 3 · Proof · 1,002 chars')
    expect(m.text).not.toContain('\n')
    expect(m.text).not.toContain(GOOD_BODY.slice(0, 40))
  })

  it('stays under Slack limits: long drafts split at paragraph boundaries only', () => {
    const para = 'word '.repeat(150).trim() // 749 chars
    const body = Array.from({ length: 9 }, () => para).join('\n\n')
    const m = buildContentMessage({ ...draft, body })
    const t = richTexts(m.blocks).slice(0, -1)
    expect(t.length).toBeGreaterThan(1)
    for (const c of t) expect(c.length).toBeLessThanOrEqual(2900)
    for (const c of t) expect(c.split('\n\n').every((p) => p === para)).toBe(true)
    expect(t.join('\n\n')).toBe(body)
    expect(m.blocks.length).toBeLessThanOrEqual(50)
  })

  it('decided drafts keep the same formatting, lose their buttons and say who decided', () => {
    const live = buildContentMessage({ ...draft, created_at: at })
    const skipped = buildContentMessage({ ...draft, created_at: at, status: 'skipped', decided_by: 'U0OWNER' })
    expect(skipped.blocks.slice(0, 5)).toEqual(live.blocks.slice(0, 5))
    expect(skipped.blocks).toHaveLength(6)
    expect(skipped.blocks[5]).toEqual({ type: 'context', elements: [{ type: 'mrkdwn', text: 'Skipped by <@U0OWNER>.' }] })
    expect(JSON.stringify(buildContentMessage({ ...draft, status: 'superseded', decided_by: 'U0OWNER' }).blocks.at(-1))).toContain('Redo requested by <@U0OWNER>')
    expect(JSON.stringify(buildContentMessage({ ...draft, status: 'skipped', decided_by: '<!channel>' }).blocks)).not.toContain('<!channel>')
  })

  it('context line names the Hand-raiser variant', () => {
    expect(contextLine({ ...draft, slot: 'hand_raiser', variant: 'breakdown', formula: 'F6' })).toBe('Hand-raiser (breakdown) · F6 · 1,002 chars · facts #7, #1')
  })
})

describe('Slack interaction parsing', () => {
  const form = (payload: unknown) => `payload=${encodeURIComponent(JSON.stringify(payload))}`
  const button = (action_id: string, value?: string) => ({
    type: 'block_actions', team: { id: 'T0AAA' }, user: { id: 'U0USER' }, container: { channel_id: 'C0AAA', message_ts: '1.2' },
    actions: [{ action_id, ...(value ? { value } : {}) }],
  })
  it('maps Redo / Skip to a content_button with the draft id', () => {
    expect(parseInteraction(form(button(CONTENT_ACTION_IDS.redo, '42')))).toEqual({ kind: 'content_button', decision: 'redo', team: 'T0AAA', user: 'U0USER', channel: 'C0AAA', message_ts: '1.2', draft_id: 42 })
    expect(parseInteraction(form(button(CONTENT_ACTION_IDS.skip, '42')))).toMatchObject({ kind: 'content_button', decision: 'skip' })
    expect(parseInteraction(form(button(CONTENT_ACTION_IDS.skip, 'x')))).toBeNull()
  })
})

describe('post matching', () => {
  it('matches a lightly edited post, not an unrelated one', () => {
    expect(similarity(GOOD_BODY, GOOD_BODY)).toBe(1)
    const edited = GOOD_BODY.slice(0, 500).replace('hiring faster', 'hiring fast').replace('another late night', 'one more late night')
    expect(similarity(GOOD_BODY.slice(0, 500), edited)).toBeGreaterThan(0.6)
    expect(similarity(GOOD_BODY, 'Huge congrats to the team on our new office opening this week, grateful for everyone.')).toBeLessThan(0.1)
  })

  it('each post and draft is used once, and a post must come after its draft', () => {
    const drafts = [{ id: 1, body: GOOD_BODY, created_at: '2026-12-01T14:30:00Z' }]
    const posts = [
      { post_id: 'a', text_excerpt: GOOD_BODY.slice(0, 500), posted_at: '2026-12-01T16:00:00Z' },
      { post_id: 'b', text_excerpt: GOOD_BODY.slice(0, 480), posted_at: '2026-12-02T16:00:00Z' },
      { post_id: 'old', text_excerpt: GOOD_BODY.slice(0, 500), posted_at: '2026-11-01T16:00:00Z' },
    ]
    const m = matchPosts(posts, drafts)
    expect(m).toHaveLength(1)
    expect(['a', 'b']).toContain(m[0].post_id)
    expect(matchPosts([posts[2]], drafts)).toEqual([])
  })
})
