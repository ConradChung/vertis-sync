import { followupDue, type ReplyDeskConfig } from '@/lib/replydesk/config'
import type { ThreadRow } from '@/lib/replydesk/engine'
import type { SnakeState } from '@/lib/snake/layout'

export interface FollowupStep {
  title: string
  /** When the step is (or was) scheduled; null when it cannot be worked out. */
  due_at: string | null
  state: SnakeState
}

export interface FollowupView {
  schedule: 'followup' | 'checkin'
  steps: FollowupStep[]
}

/**
 * A lead's follow-up schedule as steps (pure, read-only), from the reply-desk
 * thread row and the configured days: sent / due now / upcoming.
 *   followup  Day 2, 5, 9, 14, 21 … from the anchor; steps before `next_step`
 *             are sent (done); the next one is current once it is due, else
 *             upcoming; after the lead replies the rest are skipped
 *   checkin   one "not now" check-in: sent, due, or upcoming
 * Null when the thread has never had a schedule.
 */
export function followupView(thread: Pick<ThreadRow, 'schedule' | 'anchor_at' | 'next_step' | 'next_due_at' | 'stopped_reason'> | null, cfg: Pick<ReplyDeskConfig, 'followup_days'>, now: Date = new Date()): FollowupView | null {
  if (!thread) return null
  const due = (iso: string | null) => (iso ? Date.parse(iso) <= now.getTime() : false)

  const wasCheckin = thread.schedule === 'checkin' || thread.stopped_reason === 'checkin_sent' || thread.stopped_reason === 'checkin_posted'
  if (wasCheckin) {
    const sent = thread.schedule === null
    return { schedule: 'checkin', steps: [{ title: 'Check-in', due_at: thread.next_due_at, state: sent ? 'done' : due(thread.next_due_at) ? 'current' : 'upcoming' }] }
  }

  const days = cfg.followup_days
  const anchored = thread.schedule === 'followup' || thread.anchor_at !== null || thread.stopped_reason !== null
  if (!anchored || days.length === 0) return null
  const finished = thread.schedule === null && thread.stopped_reason === 'schedule_done'
  const stopped = thread.schedule === null && !finished
  const steps: FollowupStep[] = days.map((n, k) => {
    const at = thread.anchor_at ? followupDue(thread.anchor_at, k, days)?.toISOString() ?? null : null
    let state: SnakeState
    if (finished || k < thread.next_step) state = 'done'
    else if (stopped) state = 'skipped'
    else if (k === thread.next_step && due(thread.next_due_at ?? at)) state = 'current'
    else state = 'upcoming'
    return { title: `Day ${n}`, due_at: at, state }
  })
  return { schedule: 'followup', steps }
}
