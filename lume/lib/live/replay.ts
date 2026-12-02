import { dropLabel } from '@/lib/live/build'
import type { LiveBridge, LiveEvent, LiveItem, LiveRing } from '@/lib/live/types'

/** Dots drawn per node before "+N". */
export const DOT_CAP = 12
export const DAY = 86_400_000

export type ReplayWindow = '24h' | '7d'
export const windowMs = (w: ReplayWindow) => (w === '24h' ? DAY : 7 * DAY)

export interface Placed {
  item: LiveItem
  node: string
  /** When it got there. */
  at: number
  /** Set when it was filtered out at this node. */
  drop?: string
}

/** Where every item is at time `t` (items that have not started yet are absent). */
export function placeItems(items: readonly LiveItem[], t: number): Placed[] {
  const out: Placed[] = []
  for (const item of items) {
    let at: Placed | null = null
    for (const s of item.path) if (s.at <= t) at = { item, node: s.node, at: s.at, drop: s.drop }
    if (at) out.push(at)
  }
  return out
}

export interface NodeState {
  /** Items sitting here and still moving (not dropped). */
  here: Placed[]
  count: number
  /** Items filtered out at this node, and the most common reason. */
  dropped: number
  topReason: string | null
}

/** Counts, dots and drops for each node of a ring at time `t`. */
export function ringState(ring: Pick<LiveRing, 'nodes' | 'items'>, t: number): Record<string, NodeState> {
  const state: Record<string, NodeState> = {}
  for (const n of ring.nodes) state[n.id] = { here: [], count: 0, dropped: 0, topReason: null }
  const reasons: Record<string, Map<string, number>> = {}
  for (const p of placeItems(ring.items, t)) {
    const s = state[p.node]
    if (!s) continue
    if (p.drop) {
      s.dropped++
      const m = (reasons[p.node] ??= new Map())
      m.set(p.drop, (m.get(p.drop) ?? 0) + 1)
    } else {
      s.here.push(p)
      s.count++
    }
  }
  for (const [node, m] of Object.entries(reasons)) {
    let best: [string, number] | null = null
    for (const e of m) if (!best || e[1] > best[1]) best = e
    state[node].topReason = best ? dropLabel(best[0]) : null
  }
  for (const s of Object.values(state)) s.here.sort((a, b) => b.at - a.at)
  return state
}

/** At most `cap` dots, newest first, and how many more there are. */
export function capDots<T>(arr: readonly T[], cap = DOT_CAP): { shown: T[]; more: number } {
  return { shown: arr.slice(0, cap), more: Math.max(0, arr.length - cap) }
}

export interface Through {
  item: LiveItem
  at: number
  /** The node it went to next, or null if it is still here. */
  next: string | null
  /** Why it was dropped here, if it was. */
  drop: string | null
}

/** The last items through a node at time `t`, newest first. */
export function lastThrough(ring: Pick<LiveRing, 'items'>, node: string, t: number, limit = 8): Through[] {
  const out: Through[] = []
  for (const item of ring.items) {
    const path = item.path.filter((s) => s.at <= t)
    const i = path.findIndex((s) => s.node === node)
    if (i < 0) continue
    const next = path.slice(i + 1).find((s) => s.node !== node)
    out.push({ item, at: path[i].at, next: next ? next.node : null, drop: path[i].drop ?? null })
  }
  return out.sort((a, b) => b.at - a.at).slice(0, limit)
}

/** The feed as of time `t`: newest first. */
export function feedAt(events: readonly LiveEvent[], t: number, limit = 40): LiveEvent[] {
  return events.filter((e) => e.at <= t).slice(0, limit)
}

/** How many items crossed a bridge in (from, to]. */
export function bridgeCount(b: Pick<LiveBridge, 'crossings'>, from: number, to: number): number {
  return b.crossings.filter((c) => c > from && c <= to).length
}

/**
 * The replay timeline: from `now - window` to `now`, advancing `speed`
 * milliseconds of data per millisecond of wall time. Returns the data time for
 * a wall-clock offset and whether it has reached the end.
 */
export function timelineAt(now: number, window: ReplayWindow, wallElapsedMs: number, secondsForWindow = 40): { t: number; done: boolean; progress: number } {
  const span = windowMs(window)
  const speed = span / (secondsForWindow * 1000)
  const progress = Math.min(1, Math.max(0, (wallElapsedMs * speed) / span))
  return { t: now - span + progress * span, done: progress >= 1, progress }
}

/** The pulses that fall in (from, to], thinned so a ring shows at most one per `minGapMs` of data time. */
export function pulsesBetween(ring: Pick<LiveRing, 'pulses'>, from: number, to: number, minGapMs = 0): number[] {
  const out: number[] = []
  for (const p of ring.pulses) {
    if (p <= from || p > to) continue
    if (out.length && minGapMs && p - out[out.length - 1] < minGapMs) continue
    out.push(p)
  }
  return out
}
