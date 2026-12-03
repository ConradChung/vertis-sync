import type { Block } from '@/lib/slack/card'
import { esc } from '@/lib/slack/card'
import { ptParts } from '@/lib/content/config'
import { SLOT_LABEL, type Slot, type Variant } from '@/lib/content/slots'
import { labelledLiteral, literalBlocks, oneLineText } from '@/lib/slack/literal'

/**
 * The #content-gen message for one draft (pure). Built to copy: a short
 * header, the draft alone in rich_text block(s) (shown literally, paragraph
 * breaks and * _ < & kept, which a section's plain_text does not do: it
 * arrived as one solid paragraph), a divider, one context line, the first
 * comment in its own rich_text block, then Redo / Skip. Redo / Skip only
 * touch Lume's own rows; nothing is posted to LinkedIn, ever. The same
 * builder renders every later update (Skip, Redo, Posted).
 */

export const CONTENT_ACTION_IDS = { redo: 'content_redo', skip: 'content_skip' } as const

export interface ContentMessageInput {
  id: number
  slot: Slot
  variant: Variant | null
  formula: string
  body: string
  first_comment: string
  char_count: number
  fact_ids: number[]
  status: string
  decided_by?: string | null
  /** When the draft was made (ISO); the header shows its Pacific day. */
  created_at?: string | null
}

export function contextLine(d: ContentMessageInput): string {
  const slot = SLOT_LABEL[d.slot] + (d.variant ? ` (${d.variant})` : '')
  return `${slot} · ${d.formula} · ${d.char_count.toLocaleString('en-US')} chars · facts ${d.fact_ids.map((id) => `#${id}`).join(', ')}`
}

const USER = /^[UW][A-Z0-9]{2,30}$/

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Wed Dec 3" in Pacific time, or null with no usable date. */
export function dayLabel(iso: string | null | undefined): string | null {
  const t = iso ? new Date(iso) : null
  if (!t || Number.isNaN(t.getTime())) return null
  const p = ptParts(t)
  const [, m, d] = p.date.split('-').map(Number)
  return `${DAY[p.weekday]} ${MONTH[m - 1]} ${d}`
}

export function headerLine(d: ContentMessageInput): string {
  return ['LinkedIn draft', dayLabel(d.created_at), SLOT_LABEL[d.slot] + (d.variant ? ` (${d.variant})` : '')].filter(Boolean).join(' · ')
}

export function buildContentMessage(d: ContentMessageInput): { text: string; blocks: Block[] } {
  const blocks: Block[] = [
    { type: 'section', text: { type: 'mrkdwn', text: `*${esc(headerLine(d))}*` } },
    ...literalBlocks(d.body),
    { type: 'divider' },
    { type: 'context', elements: [{ type: 'mrkdwn', text: esc(contextLine(d)) }] },
  ]
  if (d.first_comment.trim()) blocks.push(labelledLiteral('First comment', d.first_comment))
  const by = d.decided_by && USER.test(d.decided_by) ? ` by <@${d.decided_by}>` : ''
  if (d.status === 'accepted') {
    blocks.push({
      type: 'actions',
      elements: [
        { type: 'button', action_id: CONTENT_ACTION_IDS.redo, text: { type: 'plain_text', text: 'Redo' }, value: String(d.id) },
        { type: 'button', action_id: CONTENT_ACTION_IDS.skip, text: { type: 'plain_text', text: 'Skip' }, value: String(d.id) },
      ],
    })
  } else if (d.status === 'skipped') {
    blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: `Skipped${by}.` }] })
  } else if (d.status === 'superseded') {
    blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: `Redo requested${by}. The new draft follows.` }] })
  } else if (d.status === 'posted') {
    blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: 'Posted on LinkedIn.' }] })
  }
  return { text: oneLineText(`${headerLine(d)} · ${d.char_count.toLocaleString('en-US')} chars`), blocks }
}
