'use client'

import Link from 'next/link'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { StepGlyph } from '@/components/ui/marks'
import { layoutSnake, perRowFor, progressIndex, progressedLength, ROW_PITCH, SLOT_H, type SnakeState } from '@/lib/snake/layout'
import { cn } from '@/lib/utils'

export type SnakeStep = {
  /** Stable key (and `data-step`); the index is used when absent. */
  id?: string
  title: string
  /** One line: a date, a count, a duration. */
  meta?: string
  state: SnakeState
  /** Overrides the accessible name (default: title, state, meta). */
  label?: string
  /** Navigates (a link) … */
  href?: string
  /** … or runs a handler (a button). */
  onSelect?: () => void
}

const STATE_WORD: Record<SnakeState, string> = { done: 'done', current: 'current', upcoming: 'upcoming', skipped: 'skipped', failed: 'failed' }

const TITLE_TONE: Record<SnakeState, string> = {
  current: 'text-fg',
  done: 'text-fg-70',
  upcoming: 'text-fg-46',
  skipped: 'text-fg-46',
  failed: 'text-fg',
}

/** The accessible name of a step: title, state, then the meta line. */
export const stepLabel = (s: Pick<SnakeStep, 'title' | 'state' | 'meta'>) => `${s.title}, ${STATE_WORD[s.state]}${s.meta ? `, ${s.meta}` : ''}`

/**
 * A snake timeline: steps on one continuous line that runs left to right
 * across the first row, makes a rounded U-turn at the edge, runs right to left
 * across the second, and so on. Every step has an identical fixed slot (title
 * and meta each on one line, truncated with a tooltip), so rows line up; the
 * line is one 1.5px SVG path behind the nodes, lime up to and including the
 * current step and hairline grey after it. The list is an `<ol>` in step order
 * (so keyboard focus follows reading order, not the visual snake) and the SVG
 * is decorative.
 *
 * `perRow` defaults to 5 on desktop, 4 on narrow desktop and 2 on a phone, by
 * the width of the container. `selectedId` marks the step whose panel is open.
 */
export function SnakeTimeline({
  steps,
  perRow,
  selectedId,
  label,
  width: fixedWidth,
  className,
}: {
  steps: readonly SnakeStep[]
  perRow?: number
  selectedId?: string | null
  label: string
  /** A fixed width in px (tests, fixtures); otherwise the container's width is measured. */
  width?: number
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [measured, setMeasured] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || fixedWidth) return
    const read = () => setMeasured(Math.round(el.getBoundingClientRect().width))
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [fixedWidth])

  const width = fixedWidth ?? measured
  const p = perRow ?? perRowFor(width || 1000)
  const layout = layoutSnake({ count: steps.length, perRow: p, width: width || 1000 })
  const idx = progressIndex(steps.map((s) => s.state))
  const lit = progressedLength(layout, idx)
  const total = layout.total

  return (
    <div ref={ref} className={cn('relative w-full', className)} style={{ height: layout.height }} data-snake data-per-row={layout.perRow} data-rows={layout.rows}>
      {width > 0 && steps.length > 0 && (
        <svg aria-hidden focusable="false" width={width} height={layout.height} viewBox={`0 0 ${width} ${layout.height}`} className="pointer-events-none absolute inset-0">
          <path d={layout.path} fill="none" stroke="var(--hairline-strong)" strokeWidth={1.5} strokeLinecap="round" />
          {lit > 0 && (
            <path
              d={layout.path}
              data-lit={lit}
              fill="none"
              stroke="var(--chart-point)"
              strokeWidth={1.5}
              strokeLinecap="round"
              pathLength={total}
              strokeDasharray={`${lit} ${total + 1}`}
              style={{ transition: 'stroke-dasharray 300ms ease-out' }}
            />
          )}
        </svg>
      )}
      <ol aria-label={label} className="absolute inset-0 m-0 list-none p-0">
        {steps.map((s, i) => {
          const slot = layout.slots[i]
          const R = layout.radius
          const selected = selectedId != null && s.id === selectedId
          // Inside a slot the node sits R in from the leading edge (so the line's U-turn lands on it); the text
          // runs from just behind the node toward the far side, leaving R clear for the turn.
          const nodeLeft = slot.dir === 1 ? R - 9 : `calc(100% - ${R + 9}px)`
          const body: ReactNode = (
            <>
              <span className="absolute top-0 z-10 grid size-[18px] place-items-center rounded-full bg-background" style={{ left: nodeLeft }}>
                <StepGlyph state={s.state} />
              </span>
              <span
                className={cn('absolute top-6 flex min-w-0 flex-col', slot.dir === 1 ? 'items-start text-left' : 'items-end text-right')}
                style={slot.dir === 1 ? { left: R - 8, right: R } : { left: R, right: R - 8 }}
              >
                <span data-title className={cn('block w-full truncate text-[13px] leading-[18px] font-medium', TITLE_TONE[s.state])} title={s.title}>
                  {s.title}
                </span>
                {s.meta && (
                  <span data-meta className="block w-full truncate text-[12px] leading-4 text-fg-46 tabular-nums" title={s.meta}>
                    {s.meta}
                  </span>
                )}
              </span>
            </>
          )
          const common = {
            'data-step': s.id ?? String(i),
            'data-state': s.state,
            'aria-current': selected || s.state === 'current' ? ('step' as const) : undefined,
            className: cn(
              'absolute inset-0 block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring',
              (s.href || s.onSelect) && 'cursor-pointer hover:bg-secondary',
              selected && 'bg-secondary'
            ),
          }
          return (
            <li
              key={s.id ?? i}
              data-row={slot.row}
              data-col={slot.col}
              className="absolute"
              style={{ left: `${(slot.col * 100) / layout.perRow}%`, width: `${100 / layout.perRow}%`, top: slot.row * ROW_PITCH, height: SLOT_H }}
            >
              {s.href ? (
                <Link href={s.href} aria-label={s.label ?? stepLabel(s)} {...common}>
                  {body}
                </Link>
              ) : s.onSelect ? (
                <button type="button" onClick={s.onSelect} aria-label={s.label ?? stepLabel(s)} {...common}>
                  {body}
                </button>
              ) : (
                <div role="group" aria-label={s.label ?? stepLabel(s)} {...common}>
                  {body}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
