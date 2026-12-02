import { isDate, pilotCheckins, shortDate, type PilotFields } from '@/lib/crm/pilot'
import { ownerDate } from '@/lib/time/owner'
import type { SnakeState } from '@/lib/snake/layout'

export interface TimelineStep {
  id: string
  title: string
  meta?: string
  state: SnakeState
}

/**
 * A pilot as ordered steps (pure, read-only): the start, the day-10 and day-25
 * check-ins and the decision. Driven only by the fields a deal already has;
 * nothing is stored for the timeline.
 *   start      done once its date has come, else upcoming
 *   check-in   done (ticked) · current (due or late) · upcoming · skipped (the deal left Pilot unticked)
 *   decision   Paid / Won done · Lost skipped · otherwise upcoming
 */
export function pilotTimelineSteps(d: PilotFields, today: string): TimelineStep[] {
  const hasStart = isDate(d.pilot_start_date)
  const steps: TimelineStep[] = [
    {
      id: 'start',
      title: 'Pilot start',
      meta: hasStart ? shortDate(d.pilot_start_date!) : undefined,
      state: hasStart && d.pilot_start_date! <= today ? 'done' : 'upcoming',
    },
  ]
  const checkins = pilotCheckins(d, today)
  if (checkins.length) {
    for (const c of checkins) {
      const state: SnakeState = c.state === 'done' ? 'done' : c.state === 'due' ? 'current' : c.state === 'not_done' ? 'skipped' : 'upcoming'
      steps.push({
        id: `checkin-${c.day}`,
        title: `Day ${c.day} check-in`,
        meta: c.state === 'done' && c.done_at ? `Done ${shortDate(ownerDate(c.done_at))}` : c.state === 'due' && c.days_late > 0 ? `Due ${shortDate(c.due_date)} · ${c.days_late} d late` : `Due ${shortDate(c.due_date)}`,
        state,
      })
    }
  } else {
    // No start date yet: the check-ins are scheduled from it, so they have no dates.
    for (const day of [10, 25]) steps.push({ id: `checkin-${day}`, title: `Day ${day} check-in`, state: 'upcoming' })
  }
  const closed = d.stage === 'Paid' || d.stage === 'Won' || d.stage === 'Lost'
  steps.push({
    id: 'decision',
    title: closed ? d.stage : 'Decision',
    meta: closed ? undefined : 'Paid or not',
    state: d.stage === 'Lost' ? 'skipped' : d.stage === 'Paid' || d.stage === 'Won' ? 'done' : 'upcoming',
  })
  return steps
}
