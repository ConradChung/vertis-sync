import { describe, expect, it } from 'vitest'
import { RINGS, RING_BY_ID } from '@/lib/live/rings'

const ids = (r: string) => RING_BY_ID[r as keyof typeof RING_BY_ID].nodes.map((n) => n.id)
const labels = (r: string) => RING_BY_ID[r as keyof typeof RING_BY_ID].nodes.map((n) => n.label)

describe('the six rings and their nodes, in the owner order', () => {
  it('there are six rings, the pipeline first', () => {
    expect(RINGS.map((r) => r.id)).toEqual(['pipeline', 'content', 'signal', 'hiring', 'reply', 'outbound'])
  })

  it('1 Kaspen pipeline: Conversation → Demo → Pilot → Paid → Referral or objection', () => {
    expect(labels('pipeline')).toEqual(['Conversation', 'Demo', 'Pilot', 'Paid', 'Referral or objection'])
  })

  it('2 Content loop', () => {
    expect(labels('content')).toEqual(['Objection heard', 'Facts bank', 'Draft written', 'Posted by Frank', 'Engagement'])
  })

  it('3 Signal loop', () => {
    expect(labels('signal')).toEqual(['Post seen', 'Person captured', 'Owner-operator check', 'Doors (500+)', 'Email found', 'Card sent'])
  })

  it('4 Hiring loop', () => {
    expect(labels('hiring')).toEqual(['Job search', 'Role parsed', 'Company check', 'Doors', 'Contact found', 'Draft'])
  })

  it('5 Reply loop', () => {
    expect(labels('reply')).toEqual(['Reply in', 'Labelled', 'Draft posted', 'Sent', 'Follow-up due'])
  })

  it('6 Outbound email loop is in exactly this order', () => {
    expect(labels('outbound')).toEqual(['Lead source', 'Verification', 'Enrichment', 'Email finding', 'Copy ghostwriter', 'Sequencer'])
    expect(ids('outbound')).toEqual(['source', 'verify', 'enrich', 'finder', 'copy', 'sequencer'])
  })

  it('each ring has one accent: content indigo, signal orange, hiring yellow, reply green, pipeline lime, outbound slate', () => {
    expect(Object.fromEntries(RINGS.map((r) => [r.id, r.accent]))).toEqual({ pipeline: 'lime', content: 'indigo', signal: 'orange', hiring: 'yellow', reply: 'green', outbound: 'slate' })
  })

  it('every node has a plain "why" line, and node ids are unique within a ring', () => {
    for (const r of RINGS) {
      expect(new Set(ids(r.id)).size).toBe(r.nodes.length)
      for (const n of r.nodes) expect(n.why.length, r.id + ':' + n.id).toBeGreaterThan(20)
    }
  })

  it('nodes that wait on a person carry a gate, and the spend caps sit on the paid steps', () => {
    const gate = (r: string) => RING_BY_ID[r as keyof typeof RING_BY_ID].nodes.filter((n) => n.gate).map((n) => n.id)
    expect(gate('signal')).toEqual(['card'])
    expect(gate('content')).toEqual(['posted'])
    expect(gate('reply')).toEqual(['draft'])
    expect(gate('outbound')).toEqual(['verify', 'enrich', 'sequencer'])
    const cap = RINGS.flatMap((r) => r.nodes.filter((n) => n.cap).map((n) => r.id + ':' + n.id + ':' + n.cap))
    expect(cap).toEqual(['content:draft:content', 'signal:seen:signal', 'hiring:search:hiring', 'reply:draft:reply', 'outbound:verify:check'])
  })
})
