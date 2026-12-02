import type { Week } from '@/lib/scoreboard/week'
import { weekOf } from '@/lib/scoreboard/week'
import { addDays } from '@/lib/crm/pilot'

/** The weekly scoreboard's three counts (pure). */
export interface ScoreCounts {
  /** Deals that entered Conversation this week. */
  conversations: number
  /** Deals whose pilot start date falls in this week. */
  pilots_started: number
  /** Deals that entered Paid this week. */
  pilots_paid: number
}

/** A `stage_changed` activity, as the scoreboard reads it. */
export interface StageChange {
  deal_id: string
  to: string | null
  occurred_at: string
}

export interface PilotStart {
  id: string
  pilot_start_date: string | null
}

/**
 * Counts for one week. A deal counts once per column however often it was
 * moved in and out; changes outside [start, end) and pilot dates outside the
 * week's dates are ignored, so callers may pass a wider window.
 */
export function countScoreboard(changes: readonly StageChange[], starts: readonly PilotStart[], week: Week): ScoreCounts {
  const from = Date.parse(week.start_iso)
  const to = Date.parse(week.end_iso)
  const entered = (stage: string) => {
    const ids = new Set<string>()
    for (const c of changes) {
      const t = Date.parse(c.occurred_at)
      if (c.to === stage && Number.isFinite(t) && t >= from && t < to) ids.add(c.deal_id)
    }
    return ids.size
  }
  const started = new Set<string>()
  for (const s of starts) if (s.pilot_start_date && s.pilot_start_date >= week.start && s.pilot_start_date < week.end) started.add(s.id)
  return { conversations: entered('Conversation'), pilots_started: started.size, pilots_paid: entered('Paid') }
}

/** How many weeks of Conversation history the Today chart draws (this week last). */
export const HISTORY_WEEKS = 8

/** The `HISTORY_WEEKS` weeks ending with the one holding `now`, oldest first (pure). */
export function historyWeeks(now: Date | string | number = new Date(), n: number = HISTORY_WEEKS): Week[] {
  const cur = weekOf(now)
  return Array.from({ length: n }, (_, i) => weekOf(`${addDays(cur.start, -7 * (n - 1 - i))}T12:00:00Z`))
}

/** Deals that entered Conversation in each week, oldest first (pure; one count per deal per week). */
export function conversationHistory(changes: readonly StageChange[], weeks: readonly Week[]): number[] {
  return weeks.map((w) => countScoreboard(changes, [], w).conversations)
}

/** The three scoreboard counts for each week, oldest first (pure): what the three Today charts draw. */
export function scoreboardHistory(changes: readonly StageChange[], starts: readonly PilotStart[], weeks: readonly Week[]): { conversations: number[]; pilots_started: number[]; pilots_paid: number[] } {
  const per = weeks.map((w) => countScoreboard(changes, starts, w))
  return { conversations: per.map((c) => c.conversations), pilots_started: per.map((c) => c.pilots_started), pilots_paid: per.map((c) => c.pilots_paid) }
}

/**
 * Conversations entered in last week up to the same moment as `now` is into
 * this week (pure). It is the fair comparison for the part-way-through count
 * of the current week; a full previous week is not.
 */
export function conversationsSamePointLastWeek(changes: readonly StageChange[], now: Date | string | number = new Date()): number {
  const cur = weekOf(now)
  const prev = weekOf(`${addDays(cur.start, -7)}T12:00:00Z`)
  const elapsed = new Date(now).getTime() - Date.parse(cur.start_iso)
  if (!Number.isFinite(elapsed) || elapsed < 0) return 0
  const cutoff = new Date(Date.parse(prev.start_iso) + elapsed).toISOString()
  return countScoreboard(changes, [], { ...prev, end_iso: cutoff }).conversations
}

export interface Scoreboard {
  week: Pick<Week, 'start' | 'end' | 'label'>
  counts: ScoreCounts
  /** Conversations per week for the last `HISTORY_WEEKS` weeks, oldest first, this week last. Absent when it could not be read. */
  history?: number[]
  /** Conversations in last week up to the same point of the week as now: the fair comparison for this week's count. */
  prev_to_date?: number
  /** Pilots started and pilots paid per week for the same weeks as `history`. */
  pilots_started_history?: number[]
  pilots_paid_history?: number[]
  top_objection: string | null
}
