/**
 * The /live page's data model (client-safe). Every item is a real record; its
 * `path` is the list of nodes it has been at, with the time it got there, so
 * the same payload draws "now" and replays the last 24 hours or 7 days.
 */
export type RingId = 'pipeline' | 'content' | 'signal' | 'hiring' | 'reply' | 'outbound'
export type Accent = 'lime' | 'indigo' | 'orange' | 'yellow' | 'green' | 'slate'

export interface NodeDef {
  id: string
  label: string
  /** A shorter label for the small rings. */
  short: string
  /** One plain line on why this step exists (the owner edits these). */
  why: string
  /** What a person has to do here: the node carries a lock mark. */
  gate?: string
  /** The spend cap that applies here (key into `LivePayload.caps`). */
  cap?: string
}

export interface RingDef {
  id: RingId
  label: string
  accent: Accent
  nodes: NodeDef[]
  /** pg_cron job names whose runs are this ring's pulses. */
  jobs: string[]
}

export interface PathStep {
  node: string
  at: number
  /** Present when the item was filtered out here. */
  drop?: string
}

export interface LiveItem {
  id: string
  ring: RingId
  /** A company or person name, a list title: never an email or phone number. */
  label: string
  path: PathStep[]
}

export interface RingJob {
  name: string
  schedule: string
  active: boolean
  last: number | null
  next: number | null
}

export interface LiveRing {
  id: RingId
  label: string
  accent: Accent
  nodes: NodeDef[]
  items: LiveItem[]
  /** One lap per scheduled run, as epoch ms (real runs where cron history reaches back, the schedule beyond). */
  pulses: number[]
  jobs: RingJob[]
  /** Set when the loop is not running (drawn dimmed, still showing its counts). */
  paused?: string
  /** Per node: records the source does not have yet. */
  empty: string[]
}

export interface LiveBridge {
  id: string
  label: string
  from: { ring: RingId; node: string }
  to: { ring: RingId; node: string }
  /** When an item crossed. */
  crossings: number[]
}

export interface LiveEvent {
  at: number
  ring: RingId
  node: string
  /** The company, person or list the event is about. */
  name: string
  /** Why it was dropped here, when it was. */
  drop?: string
}

export interface LiveCap {
  label: string
  spent: number
  cap: number
}

export interface LivePayload {
  now: number
  /** The start of the data (the replay's 7-day edge). */
  since: number
  rings: LiveRing[]
  bridges: LiveBridge[]
  events: LiveEvent[]
  caps: Record<string, LiveCap>
  /** Pilots with a start date, and how many have ticked each check-in: the ticks on the Pilot arc. */
  pilot: { started: number; day10: number; day25: number }
}
