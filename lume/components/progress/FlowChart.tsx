'use client'

import { SnakeTimeline, type SnakeStep } from '@/components/ui/snake-timeline'
import { STATE_WORD, type FlowNode, type StepId, type StepState } from '@/lib/progress/flow'
import type { SnakeState } from '@/lib/snake/layout'

const STATE_OF: Record<StepState, SnakeState> = { done: 'done', active: 'current', needs_you: 'current', failed: 'failed', skipped: 'skipped', todo: 'upcoming' }

/** The one line under a step: your move / the running count / its first fact. */
function metaOf(n: FlowNode): string | undefined {
  if (n.state === 'needs_you') return 'Your move'
  if (n.state === 'active' && n.progress) return `${n.progress.done.toLocaleString('en-US')} of ${n.progress.total.toLocaleString('en-US')}`
  return n.metrics[0]
}

export interface FlowChartProps {
  nodes: readonly FlowNode[]
  selected: StepId
  onSelect: (id: StepId) => void
}

/** The run's steps as the shared snake timeline: lime up to the current step. A step selects its panel below. */
export function stepsOf(nodes: readonly FlowNode[], onSelect: (id: StepId) => void): SnakeStep[] {
  return nodes.map((n) => ({
    id: n.id,
    title: n.label,
    // The accessible name keeps the state word the page always used ("Validate: Running", "Campaign: Your move").
    label: `${n.label}: ${STATE_WORD[n.state]}`,
    meta: metaOf(n),
    state: STATE_OF[n.state],
    onSelect: () => onSelect(n.id),
  }))
}

export function FlowChart({ nodes, selected, onSelect }: FlowChartProps) {
  return <SnakeTimeline label="Pipeline" steps={stepsOf(nodes, onSelect)} selectedId={selected} />
}
