import type { LiveBridge, LiveItem, LiveRing } from '@/lib/live/types'

/**
 * Where there is activity (pure): the arcs items just travelled, the dots that
 * just arrived, and the bridges something just crossed.
 */
export interface Arc {
  /** Node index the item left, and the one it is at. */
  from: number
  to: number
  count: number
}

/**
 * The arc between the node each item just left and the node it is at (items that
 * did move and were not dropped), for moves made within `windowMs` before `t`:
 * older moves are history, and the ring stays calm.
 */
export function activeArcs(ring: Pick<LiveRing, 'nodes' | 'items'>, t: number, windowMs: number): Arc[] {
  const idx = new Map(ring.nodes.map((n, i) => [n.id, i]))
  const arcs = new Map<string, Arc>()
  for (const item of ring.items) {
    const path = item.path.filter((s) => s.at <= t)
    const last = path[path.length - 1]
    if (!last || last.drop || t - last.at >= windowMs) continue
    const prev = [...path].reverse().find((s) => s.node !== last.node && !s.drop)
    if (!prev) continue
    const from = idx.get(prev.node)
    const to = idx.get(last.node)
    if (from === undefined || to === undefined) continue
    const key = from + '>' + to
    const a = arcs.get(key)
    if (a) a.count++
    else arcs.set(key, { from, to, count: 1 })
  }
  return [...arcs.values()]
}

/** Item ids (with the time they arrived) whose last step is within `windowMs` before `t`: the dots that bloom. */
export function recentArrivals(items: readonly LiveItem[], t: number, windowMs: number): string[] {
  const out: string[] = []
  for (const item of items) {
    let last: LiveItem['path'][number] | null = null
    for (const s of item.path) if (s.at <= t) last = s
    if (last && !last.drop && t - last.at < windowMs) out.push(item.id + ':' + last.at)
  }
  return out
}

/** True when an item crossed the bridge within `windowMs` before `t`. */
export function bridgeActive(b: Pick<LiveBridge, 'crossings'>, t: number, windowMs: number): boolean {
  return b.crossings.some((c) => c <= t && t - c < windowMs)
}
