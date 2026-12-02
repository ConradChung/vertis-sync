import { CircleAlert, CircleCheck, CircleDashed, CircleDot, CircleSlash2, Clock, type LucideIcon } from 'lucide-react'
import type { SignalSource, SignalStatus } from '@/lib/signals/merge'
import { cn } from '@/lib/utils'

/**
 * Small coloured marks, used the way Linear does: a 14-16px glyph or a dot
 * beside neutral text, never a fill, border, button or large text. One
 * meaning per colour, the same on every page:
 *   yellow in progress / working · indigo done / won / paid / sent · orange
 *   waiting or planned · green health / live · red overdue / error · slate
 *   neutral. Not started and lost are grey.
 */
export type Tone = 'yellow' | 'indigo' | 'orange' | 'green' | 'red' | 'slate' | 'grey'

export const TONE_TEXT: Record<Tone, string> = {
  yellow: 'text-yellow',
  indigo: 'text-indigo',
  orange: 'text-orange',
  green: 'text-green',
  red: 'text-red',
  slate: 'text-slate',
  grey: 'text-fg-46',
}

/** A 6px dot in a tone (health, live, source). */
export function Dot({ tone, className }: { tone: Tone; className?: string }) {
  return <span aria-hidden data-tone={tone} className={cn('inline-block size-1.5 shrink-0 rounded-full bg-current', TONE_TEXT[tone], className)} />
}

/** Signal sources: Post comments indigo, Hiring yellow, Influencers orange, Reddit slate. */
export const SOURCE_TONE: Record<SignalSource, Tone> = { comment: 'indigo', hiring: 'yellow', influencer: 'orange', reddit: 'slate' }
/** The same by the display label (the Today queue carries labels). */
export const SOURCE_LABEL_TONE: Record<string, Tone> = { 'Post comment': 'indigo', Hiring: 'yellow', 'Influencer reaction': 'orange', Reddit: 'slate' }

type Mark = { icon: LucideIcon; tone: Tone; dashed?: boolean }

/** Pipeline stages, Linear-style: not started grey dashed · in progress yellow · waiting or planned orange · won / paid indigo check · lost grey · bounced (an error) red. */
const STAGE_MARK: Record<string, Mark> = {
  Contacted: { icon: CircleDashed, tone: 'grey' },
  Replied: { icon: CircleDot, tone: 'yellow' },
  Interested: { icon: CircleDot, tone: 'yellow' },
  'Meeting booked': { icon: Clock, tone: 'orange' },
  Won: { icon: CircleCheck, tone: 'indigo' },
  Lost: { icon: CircleSlash2, tone: 'grey' },
  Bounced: { icon: CircleAlert, tone: 'red' },
  'Not now': { icon: CircleSlash2, tone: 'grey' },
  Conversation: { icon: CircleDot, tone: 'yellow' },
  Demo: { icon: Clock, tone: 'orange' },
  Pilot: { icon: CircleDot, tone: 'yellow' },
  Paid: { icon: CircleCheck, tone: 'indigo' },
}

export const stageMark = (stage: string): Mark => STAGE_MARK[stage] ?? { icon: CircleDashed, tone: 'grey' }

export function StageGlyph({ stage, className }: { stage: string; className?: string }) {
  const { icon: Icon, tone } = stageMark(stage)
  return <Icon aria-hidden data-tone={tone} strokeWidth={1.75} className={cn('size-3.5 shrink-0', TONE_TEXT[tone], className)} />
}

/** A signal account's status: new grey dashed · working yellow · replied indigo check · dropped grey. */
const STATUS_MARK: Record<SignalStatus, Mark> = {
  new: { icon: CircleDashed, tone: 'grey' },
  working: { icon: CircleDot, tone: 'yellow' },
  replied: { icon: CircleCheck, tone: 'indigo' },
  dropped: { icon: CircleSlash2, tone: 'grey' },
}

export function StatusGlyph({ status, className }: { status: SignalStatus; className?: string }) {
  const { icon: Icon, tone } = STATUS_MARK[status]
  return <Icon aria-hidden data-tone={tone} strokeWidth={1.75} className={cn('size-3.5 shrink-0', TONE_TEXT[tone], className)} />
}

/** A snake-timeline step state: done indigo check · current lime ring with a filled centre · upcoming grey dashed · skipped grey slashed · failed red. */
export type StepState = 'done' | 'current' | 'upcoming' | 'skipped' | 'failed'

export const STEP_MARK: Record<Exclude<StepState, 'current'>, Mark> = {
  done: { icon: CircleCheck, tone: 'indigo' },
  upcoming: { icon: CircleDashed, tone: 'grey' },
  skipped: { icon: CircleSlash2, tone: 'grey' },
  failed: { icon: CircleAlert, tone: 'red' },
}

export function StepGlyph({ state, className }: { state: StepState; className?: string }) {
  if (state === 'current') {
    // A lime ring with a filled centre (lime, #C5FF32 in dark; the deeper chart lime on white).
    return (
      <svg aria-hidden data-state="current" data-tone="lime" viewBox="0 0 16 16" fill="none" className={cn('size-4 shrink-0', className)} style={{ color: 'var(--chart-point)' }}>
        <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="8" cy="8" r="2.75" fill="currentColor" />
      </svg>
    )
  }
  const { icon: Icon, tone } = STEP_MARK[state]
  return <Icon aria-hidden data-state={state} data-tone={tone} strokeWidth={1.75} className={cn('size-4 shrink-0', TONE_TEXT[tone], className)} />
}
