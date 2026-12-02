import type { RingDef, RingId } from '@/lib/live/types'

/**
 * The six loops, their nodes in order, and one plain line on why each step
 * exists. Labels are the owner's; the "why" lines are first drafts for him to
 * edit. `jobs` are the pg_cron jobs that run each loop.
 */
export const RINGS: RingDef[] = [
  {
    id: 'pipeline',
    label: 'Kaspen pipeline',
    accent: 'lime',
    jobs: ['crm-followup-tick'],
    nodes: [
      { id: 'conversation', label: 'Conversation', short: 'Conversation', why: 'A property manager is talking to us. Everything before this is volume; this is where it becomes a relationship.' },
      { id: 'demo', label: 'Demo', short: 'Demo', why: 'They see the product on their own data. A booked demo is the first real commitment from their side.' },
      { id: 'pilot', label: 'Pilot', short: 'Pilot', why: 'A short paid-in-kind trial with check-ins on day 10 and day 25, so problems surface while they are cheap to fix.' },
      { id: 'paid', label: 'Paid', short: 'Paid', why: 'The pilot turned into a paying customer. The only outcome the whole system is built to produce.' },
      { id: 'referral', label: 'Referral or objection', short: 'Referral / objection', why: 'Whatever we learn at the end, a referral to ask for or an objection to answer, goes back into the content loop and the next conversation.' },
    ],
  },
  {
    id: 'content',
    label: 'Content loop',
    accent: 'indigo',
    jobs: ['lume-content-gen-tick'],
    nodes: [
      { id: 'objection', label: 'Objection heard', short: 'Objection', why: 'What prospects push back on is the best raw material for a post. The weekly top objection starts the loop.' },
      { id: 'facts', label: 'Facts bank', short: 'Facts', why: 'Posts only use real numbers and stories from here, so nothing is invented.' },
      { id: 'draft', label: 'Draft written', short: 'Draft', why: 'Drafts are written on a schedule from the facts bank, within a monthly spend cap.', cap: 'content' },
      { id: 'posted', label: 'Posted by Frank', short: 'Posted', why: 'A person reads the draft and posts it. Nothing is published automatically.', gate: 'Post the draft' },
      { id: 'engagement', label: 'Engagement', short: 'Engagement', why: 'Likes and comments on the post are the signal that feeds the next loop: who reacted is who to look at.' },
    ],
  },
  {
    id: 'signal',
    label: 'Signal loop',
    accent: 'orange',
    jobs: ['lume-signal-tick'],
    nodes: [
      { id: 'seen', label: 'Post seen', short: 'Post seen', why: 'We watch the posts that get reactions; every comment is a person who raised their hand.', cap: 'signal' },
      { id: 'captured', label: 'Person captured', short: 'Captured', why: 'The commenter becomes a record, de-duplicated against everyone we already know.' },
      { id: 'operator', label: 'Owner-operator check', short: 'Operator?', why: 'Only owner-operators of rental portfolios are worth a card. Vendors and employees drop out here.' },
      { id: 'doors', label: 'Doors (500+)', short: 'Doors 500+', why: 'Below 500 units the economics do not work, so we count doors before spending more.' },
      { id: 'email', label: 'Email found', short: 'Email found', why: 'We need a way to reach the decision maker before it is worth a person looking at it.' },
      { id: 'card', label: 'Card sent', short: 'Card sent', why: 'A finished card goes to Slack for a person to approve. Nothing is sent to the lead.', gate: 'Approve the card' },
    ],
  },
  {
    id: 'hiring',
    label: 'Hiring loop',
    accent: 'yellow',
    jobs: ['lume-hiring-signal-tick'],
    nodes: [
      { id: 'search', label: 'Job search', short: 'Job search', why: 'A property manager hiring for operations is growing or struggling. Both are a reason to talk.', cap: 'hiring' },
      { id: 'parsed', label: 'Role parsed', short: 'Role parsed', why: 'We read the posting to tell leadership roles from coordinators.' },
      { id: 'company', label: 'Company check', short: 'Company', why: 'Is it really a property manager? Staffing agencies and unrelated firms drop out here.' },
      { id: 'doors', label: 'Doors', short: 'Doors', why: 'Same rule as the signal loop: the size of the portfolio decides if it is worth the time.' },
      { id: 'contact', label: 'Contact found', short: 'Contact', why: 'We find who to write to at the company.' },
      { id: 'draft', label: 'Draft', short: 'Draft', why: 'An email is drafted for a person to read and send by hand.', gate: 'Send by hand' },
    ],
  },
  {
    id: 'reply',
    label: 'Reply loop',
    accent: 'green',
    jobs: ['lume-reply-desk-tick'],
    nodes: [
      { id: 'in', label: 'Reply in', short: 'Reply in', why: 'A lead answered on LinkedIn. Speed matters: the clock starts here.' },
      { id: 'labelled', label: 'Labelled', short: 'Labelled', why: 'We read what they meant: interested, a question, not now, or not interested.' },
      { id: 'draft', label: 'Draft posted', short: 'Draft posted', why: 'A reply is drafted and posted to Slack for a person to review, within a monthly cap.', gate: 'Send the reply', cap: 'reply' },
      { id: 'sent', label: 'Sent', short: 'Sent', why: 'The person sent it. This is the moment the lead is answered.' },
      { id: 'followup', label: 'Follow-up due', short: 'Follow-up', why: 'If they go quiet, follow-ups are scheduled at 2, 5, 9, 14 and 21 days, and a single check-in for "not now".' },
    ],
  },
  {
    id: 'outbound',
    label: 'Outbound email loop',
    accent: 'slate',
    jobs: ['instantly-rotate-am', 'instantly-rotate-pm', 'jobsearch-refill'],
    nodes: [
      { id: 'source', label: 'Lead source', short: 'Lead source', why: 'Lists come in from Apollo, Leadsfriday, CSVs and the signal loops.' },
      { id: 'verify', label: 'Verification', short: 'Verify', why: 'Is the company real and in our market? A paid check that waits for a tap.', gate: 'Approve the check', cap: 'check' },
      { id: 'enrich', label: 'Enrichment', short: 'Enrich', why: 'City and company details so the copy can be specific to where they operate.', gate: 'Approve the run' },
      { id: 'finder', label: 'Email finding', short: 'Email', why: 'Find a work email and validate that it will not bounce.' },
      { id: 'copy', label: 'Copy ghostwriter', short: 'Copy', why: 'The sequence is written and checked against the SOP before it can be used.' },
      { id: 'sequencer', label: 'Sequencer', short: 'Sequencer', why: 'Instantly sends it. Pushing a list or launching a campaign always waits for a tap.', gate: 'Confirm the push' },
    ],
  },
]

export const RING_BY_ID = Object.fromEntries(RINGS.map((r) => [r.id, r])) as Record<RingId, RingDef>
export const nodeIndex = (ring: RingId, node: string) => RING_BY_ID[ring].nodes.findIndex((n) => n.id === node)
