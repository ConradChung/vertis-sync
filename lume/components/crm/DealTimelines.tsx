'use client'

import { SnakeTimeline, type SnakeStep } from '@/components/ui/snake-timeline'
import { shortDate, type PilotFields } from '@/lib/crm/pilot'
import { pilotTimelineSteps } from '@/lib/crm/pilotTimeline'
import { hasPilot } from '@/components/crm/PilotLine'
import type { FollowupView } from '@/lib/replydesk/followups'
import { ownerDate } from '@/lib/time/owner'

/** A pilot as a snake timeline (start, day-10 and day-25 check-ins, decision): read-only, from the fields the deal already has. */
export function PilotTimeline({ deal }: { deal: PilotFields }) {
  if (!hasPilot(deal)) return null
  const today = ownerDate(new Date())
  const steps: SnakeStep[] = pilotTimelineSteps(deal, today).map(({ id, title, meta, state }) => ({ id, title, meta, state }))
  return (
    <section aria-label="Pilot timeline" className="pt-2">
      <SnakeTimeline label="Pilot timeline" steps={steps} />
    </section>
  )
}

/** A lead's follow-up schedule (reply desk): days sent, due now, upcoming. Read-only. */
export function FollowupSchedule({ followups }: { followups: FollowupView | null | undefined }) {
  if (!followups || followups.steps.length === 0) return null
  const steps: SnakeStep[] = followups.steps.map((s, i) => ({
    id: `followup-${i}`,
    title: s.title,
    meta: s.due_at ? shortDate(ownerDate(s.due_at)) : undefined,
    state: s.state,
  }))
  return (
    <section aria-label="Follow-up schedule" className="flex flex-col gap-1 pt-2">
      <span className="text-[12px] font-medium text-fg-46">{followups.schedule === 'checkin' ? 'Not-now check-in' : 'Follow-ups'}</span>
      <SnakeTimeline label="Follow-up schedule" steps={steps} />
    </section>
  )
}
