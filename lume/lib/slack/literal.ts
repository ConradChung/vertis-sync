/**
 * Literal text for Slack (pure). Anything a person will copy out of Slack and
 * paste somewhere else (a LinkedIn draft, a first comment) goes in a
 * rich_text block, never a section:
 *  - a section's plain_text is shown with its line breaks flattened, so a
 *    multi-paragraph draft arrived as one solid paragraph;
 *  - a section's mrkdwn would turn *, _, <, & in the draft into formatting.
 * A rich_text `text` element is shown exactly as written, "\n\n" included, and
 * copies back out with its paragraph breaks.
 */

export type RichBlock = Record<string, unknown>

/** Per-block ceiling. Slack's section limit is 3,000; kept under it for every text we put in a block. */
export const LITERAL_CHUNK = 2900

const norm = (s: string) => s.replace(/\r\n?/g, '\n').trim()

/** Break one over-long paragraph at line breaks, then spaces, never mid-word unless a word alone is too long. */
function splitLong(p: string, max: number): string[] {
  const out: string[] = []
  let rest = p
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n', max)
    if (cut < max / 2) cut = rest.lastIndexOf(' ', max)
    if (cut < max / 2) cut = max
    out.push(rest.slice(0, cut).trimEnd())
    rest = rest.slice(cut).trimStart()
  }
  if (rest) out.push(rest)
  return out
}

/** Chunks of at most `max` characters, cut only at paragraph boundaries (blank lines) when it can be. */
export function chunkParagraphs(text: string, max: number = LITERAL_CHUNK): string[] {
  const paras = norm(text).split(/\n[^\S\n]*\n\s*/).filter((p) => p.length)
  const pieces = paras.flatMap((p) => (p.length > max ? splitLong(p, max) : [p]))
  const chunks: string[] = []
  for (const p of pieces) {
    const last = chunks.length - 1
    if (last >= 0 && chunks[last].length + 2 + p.length <= max) chunks[last] += `\n\n${p}`
    else chunks.push(p)
  }
  return chunks
}

/** One rich_text block holding `text` exactly as written. */
export function richText(text: string): RichBlock {
  return { type: 'rich_text', elements: [{ type: 'rich_text_section', elements: [{ type: 'text', text }] }] }
}

/** The text as literal rich_text blocks: one per chunk, paragraph breaks kept. Empty text gives no block. */
export function literalBlocks(text: string, max: number = LITERAL_CHUNK): RichBlock[] {
  return chunkParagraphs(text, max).map(richText)
}

/** A bold label, a line break, then the literal text, in one rich_text block (copyable on its own). */
export function labelledLiteral(label: string, text: string): RichBlock {
  return {
    type: 'rich_text',
    elements: [{ type: 'rich_text_section', elements: [{ type: 'text', text: label, style: { bold: true } }, { type: 'text', text: `\n${norm(text).slice(0, LITERAL_CHUNK)}` }] }],
  }
}

/** Slack's one-line fallback for notifications: no line breaks, clipped. */
export function oneLineText(s: string, n = 200): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n - 1)}…` : t
}
