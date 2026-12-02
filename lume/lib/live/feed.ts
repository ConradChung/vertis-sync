import { dropLabel } from '@/lib/live/build'
import { feedAt } from '@/lib/live/replay'
import type { LiveEvent, LivePayload, RingId } from '@/lib/live/types'

export interface FeedLine {
  key: string
  at: number
  ring: RingId
  /** The step reached (empty for a run summary). */
  step: string
  /** The name, or the summary. */
  text: string
  /** How many identical consecutive events this line stands for. */
  count: number
  dropped: boolean
}

/**
 * One clean line per event as of time `t`, newest first: the step it reached
 * and the name. Identical consecutive events (same loop, step and outcome) are
 * folded into one line, and a loop that ran since its last event says "N runs,
 * nothing new" once.
 */
export function buildFeed(data: Pick<LivePayload, 'rings' | 'events'>, t: number, limit = 40): FeedLine[] {
  const nodeLabel = new Map<string, string>()
  for (const r of data.rings) for (const n of r.nodes) nodeLabel.set(r.id + ':' + n.id, n.label)
  const events = feedAt(data.events, t, 400)
  const lines: FeedLine[] = []
  let group: LiveEvent[] = []
  const flush = () => {
    if (!group.length) return
    const e = group[0]
    const names = group.map((g) => g.name)
    const text = group.length === 1 ? names[0] : names.slice(0, 2).join(', ') + (group.length > 2 ? ' +' + (group.length - 2) : '')
    lines.push({
      key: e.ring + ':' + e.node + ':' + e.at + ':' + group.length,
      at: e.at,
      ring: e.ring,
      step: nodeLabel.get(e.ring + ':' + e.node) ?? e.node,
      text: e.drop ? text + ' · dropped: ' + dropLabel(e.drop) : text,
      count: group.length,
      dropped: !!e.drop,
    })
    group = []
  }
  for (const e of events) {
    const g = group[0]
    if (g && g.ring === e.ring && g.node === e.node && g.drop === e.drop) group.push(e)
    else {
      flush()
      group = [e]
    }
  }
  flush()

  // Runs since each loop's last event, with nothing new to show.
  for (const r of data.rings) {
    const lastEvent = events.find((e) => e.ring === r.id)?.at ?? -Infinity
    const runs = r.pulses.filter((p) => p > lastEvent && p <= t)
    if (runs.length > 0 && t - runs[runs.length - 1] < 7 * 86_400_000) {
      lines.push({ key: r.id + ':runs:' + runs[runs.length - 1], at: runs[runs.length - 1], ring: r.id, step: '', text: runs.length + (runs.length === 1 ? ' run' : ' runs') + ', nothing new', count: runs.length, dropped: false })
    }
  }
  return lines.sort((a, b) => b.at - a.at).slice(0, limit)
}
