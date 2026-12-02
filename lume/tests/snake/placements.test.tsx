// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }))

import { FlowChart, stepsOf } from '@/components/progress/FlowChart'
import { FollowupSchedule, PilotTimeline } from '@/components/crm/DealTimelines'
import type { FlowNode } from '@/lib/progress/flow'
import { pilotTimelineSteps } from '@/lib/crm/pilotTimeline'
import { followupView } from '@/lib/replydesk/followups'

afterEach(cleanup)

const node = (id: FlowNode['id'], state: FlowNode['state'], extra: Partial<FlowNode> = {}): FlowNode => ({ id, label: id[0].toUpperCase() + id.slice(1), state, metrics: [], ...extra })

describe('Progress: the run flow as a snake timeline', () => {
  it('maps flow states to timeline states and puts the first fact (or your move / the running count) in the meta', () => {
    const nodes: FlowNode[] = [
      node('imported', 'done', { metrics: ['1,126 rows'] }),
      node('approved', 'needs_you'),
      node('validate', 'active', { progress: { done: 500, total: 1126 } }),
      node('enrich', 'failed'),
      node('campaign', 'skipped'),
      node('push', 'todo'),
    ]
    const steps = stepsOf(nodes, () => {})
    expect(steps.map((s) => s.state)).toEqual(['done', 'current', 'current', 'failed', 'skipped', 'upcoming'])
    expect(steps.map((s) => s.meta)).toEqual(['1,126 rows', 'Your move', '500 of 1,126', undefined, undefined, undefined])
  })

  it('clicking a step still selects it (the detail panel opens as before) and the selected step is marked', () => {
    const onSelect = vi.fn()
    const nodes = [node('imported', 'done'), node('approved', 'active'), node('validate', 'todo')]
    render(<FlowChart nodes={nodes} selected="approved" onSelect={onSelect} />)
    fireEvent.click(screen.getByRole('button', { name: 'Validate: Not started' }))
    expect(onSelect).toHaveBeenCalledWith('validate')
    expect(screen.getByRole('button', { name: 'Approved: Running' }).getAttribute('aria-current')).toBe('step')
    expect(screen.getByRole('list', { name: 'Pipeline' }).tagName).toBe('OL')
  })
})

describe('Deal sheet: pilot timeline', () => {
  const base = { stage: 'Pilot', pilot_start_date: '2026-11-16', pilot_checkin_10_done_at: null, pilot_checkin_25_done_at: null, referral_asked_at: null }

  it('start, day 10, day 25, decision with their dates as meta, from the existing fields', () => {
    const steps = pilotTimelineSteps({ ...base, pilot_checkin_10_done_at: '2026-11-26T18:00:00Z' }, '2026-11-30')
    expect(steps.map((s) => [s.title, s.state])).toEqual([
      ['Pilot start', 'done'],
      ['Day 10 check-in', 'done'],
      ['Day 25 check-in', 'upcoming'],
      ['Decision', 'upcoming'],
    ])
    expect(steps[0].meta).toBe('Nov 16')
    expect(steps[1].meta).toBe('Done Nov 26')
    expect(steps[2].meta).toBe('Due Dec 11')
  })

  it('an unticked check-in past its date is current (due), and says how late', () => {
    const steps = pilotTimelineSteps(base, '2026-11-28')
    expect(steps[1].state).toBe('current')
    expect(steps[1].meta).toBe('Due Nov 26 · 2 d late')
  })

  it('Paid and Won are done, Lost is skipped, and a deal that left Pilot unticked skips its check-ins', () => {
    expect(pilotTimelineSteps({ ...base, stage: 'Paid' }, '2026-12-20').at(-1)).toMatchObject({ title: 'Paid', state: 'done' })
    expect(pilotTimelineSteps({ ...base, stage: 'Lost' }, '2026-12-20').at(-1)).toMatchObject({ title: 'Lost', state: 'skipped' })
    expect(pilotTimelineSteps({ ...base, stage: 'Lost' }, '2026-12-20').slice(1, 3).map((s) => s.state)).toEqual(['skipped', 'skipped'])
  })

  it('no start date: the check-ins have no dates and the start is upcoming', () => {
    const steps = pilotTimelineSteps({ ...base, pilot_start_date: null }, '2026-11-30')
    expect(steps.map((s) => [s.state, s.meta])).toEqual([['upcoming', undefined], ['upcoming', undefined], ['upcoming', undefined], ['upcoming', 'Paid or not']])
  })

  it('renders only for a deal with a pilot, read-only (no buttons)', () => {
    const { container, rerender } = render(<PilotTimeline deal={{ ...base, stage: 'Contacted', pilot_start_date: null }} />)
    expect(container.innerHTML).toBe('')
    rerender(<PilotTimeline deal={base} />)
    expect(screen.getByRole('list', { name: 'Pilot timeline' })).toBeTruthy()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })
})

describe('Reply desk: follow-up schedule', () => {
  const cfg = { followup_days: [2, 5, 9, 14, 21] }
  const anchor = '2026-11-16T18:00:00Z'
  const now = new Date('2026-11-26T20:00:00Z')

  it('followups: sent before next_step, the next one current once due, the rest upcoming', () => {
    const v = followupView({ schedule: 'followup', anchor_at: anchor, next_step: 2, next_due_at: '2026-11-25T16:00:00Z', stopped_reason: null }, cfg, now)!
    expect(v.schedule).toBe('followup')
    expect(v.steps.map((s) => [s.title, s.state])).toEqual([['Day 2', 'done'], ['Day 5', 'done'], ['Day 9', 'current'], ['Day 14', 'upcoming'], ['Day 21', 'upcoming']])
  })

  it('the next step is upcoming (not current) until it is due', () => {
    const v = followupView({ schedule: 'followup', anchor_at: anchor, next_step: 1, next_due_at: '2026-12-01T16:00:00Z', stopped_reason: null }, cfg, now)!
    expect(v.steps.map((s) => s.state)).toEqual(['done', 'upcoming', 'upcoming', 'upcoming', 'upcoming'])
  })

  it('a reply stops the schedule: the rest are skipped; a finished schedule is all done', () => {
    const stopped = followupView({ schedule: null, anchor_at: anchor, next_step: 1, next_due_at: null, stopped_reason: 'new_inbound' }, cfg, now)!
    expect(stopped.steps.map((s) => s.state)).toEqual(['done', 'skipped', 'skipped', 'skipped', 'skipped'])
    const done = followupView({ schedule: null, anchor_at: anchor, next_step: 5, next_due_at: null, stopped_reason: 'schedule_done' }, cfg, now)!
    expect(done.steps.every((s) => s.state === 'done')).toBe(true)
  })

  it('the single "not now" check-in is sent, due or upcoming', () => {
    const t = (schedule: 'checkin' | null, due: string | null, stopped: string | null = null) => followupView({ schedule, anchor_at: anchor, next_step: 0, next_due_at: due, stopped_reason: stopped }, cfg, now)!
    expect(t('checkin', '2026-12-16T17:00:00Z').steps).toEqual([{ title: 'Check-in', due_at: '2026-12-16T17:00:00Z', state: 'upcoming' }])
    expect(t('checkin', '2026-11-25T17:00:00Z').steps[0].state).toBe('current')
    expect(t(null, '2026-11-25T17:00:00Z', 'checkin_sent').steps[0].state).toBe('done')
  })

  it('no thread, or never scheduled: nothing', () => {
    expect(followupView(null, cfg, now)).toBeNull()
    expect(followupView({ schedule: null, anchor_at: null, next_step: 0, next_due_at: null, stopped_reason: null }, cfg, now)).toBeNull()
  })

  it('renders a read-only timeline with the dates as meta, and nothing without a schedule', () => {
    const v = followupView({ schedule: 'followup', anchor_at: anchor, next_step: 1, next_due_at: '2026-12-01T16:00:00Z', stopped_reason: null }, cfg, now)!
    const { container, rerender } = render(<FollowupSchedule followups={v} />)
    expect(screen.getByRole('list', { name: 'Follow-up schedule' })).toBeTruthy()
    expect(screen.getAllByRole('group').map((g) => g.getAttribute('aria-label'))[0]).toMatch(/^Day 2, done, /)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    rerender(<FollowupSchedule followups={null} />)
    expect(container.innerHTML).toBe('')
  })
})
