'use client'

import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { DotMatrixChart } from '@/components/ui/dot-matrix-chart'
import type { Scoreboard as Board } from '@/lib/scoreboard/count'
import { sendJson } from '@/lib/validate/client'
import { cn } from '@/lib/utils'

const STATS: { key: keyof Board['counts']; label: string }[] = [
  { key: 'conversations', label: 'Conversations' },
  { key: 'pilots_started', label: 'Pilots started' },
  { key: 'pilots_paid', label: 'Pilots paid' },
]

/** Percent change of this week's conversations on last week's, as the small chip in the card corner. Only where last week had some (a real comparison). */
export function deltaOf(history: readonly number[] | undefined): number | null {
  if (!history || history.length < 2) return null
  const prev = history[history.length - 2]
  const cur = history[history.length - 1]
  if (!(prev > 0) || cur === prev) return null
  return Math.round(((cur - prev) / prev) * 1000) / 10
}

function Delta({ history }: { history: readonly number[] | undefined }) {
  const d = deltaOf(history)
  if (d === null) return null
  const up = d > 0
  const Icon = up ? ArrowUp : ArrowDown
  return (
    <span
      data-delta={up ? 'up' : 'down'}
      title="Conversations this week against last week"
      className={cn('absolute top-5 right-5 inline-flex h-6 items-center gap-1 rounded-lg px-2 text-[12px] font-medium tabular-nums', up ? 'bg-green/12 text-green' : 'bg-red/12 text-red')}
    >
      <Icon className="size-3" strokeWidth={2} aria-hidden />
      {Math.abs(d)}%
    </span>
  )
}

/**
 * This week's scoreboard: three counts from the CRM and the one line the
 * owner types, "top objection". `editable` (the owner's /today) saves the
 * line on blur or Enter; the client portal shows it read-only.
 *
 * It draws no surface of its own: the page's one surface holds it, and
 * spacing sets it apart. The numbers are plain (no accent colour). `wide`
 * (the owner's full-width /today) puts the counts and the line side by side
 * on desktop.
 */
export function Scoreboard({
  board,
  editable = false,
  wide = false,
  onSaved,
  className,
}: {
  board: Board
  editable?: boolean
  wide?: boolean
  onSaved?: (text: string | null) => void
  className?: string
}) {
  const saved = board.top_objection ?? ''
  const [text, setText] = useState(saved)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  // A newer value from the server replaces the field unless the owner is mid-edit.
  useEffect(() => {
    setText((cur) => (state === 'idle' || state === 'saved' ? saved : cur))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved])

  async function save() {
    const next = text.trim()
    if (next === saved.trim()) return
    setState('saving')
    const a = await sendJson<{ ok: true; top_objection: string | null }>('/api/scoreboard', { top_objection: next || null }, { method: 'PUT' })
    if (a.status === 200) {
      setState('saved')
      onSaved?.(a.body?.top_objection ?? null)
    } else setState('error')
  }

  return (
    <section aria-label={`Scoreboard, week of ${board.week.label}`} className={cn('flex flex-col gap-4', className)}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-[14px] font-medium text-fg-46">This week</h2>
        <span className="text-[13px] text-fg-46">{board.week.label}</span>
      </div>
      <div className={wide ? 'grid gap-3 lg:grid-cols-[1fr_1fr_1fr_1.5fr]' : 'contents'}>
        <dl className={wide ? 'contents' : 'grid grid-cols-3 gap-4'}>
          {STATS.map((s) => (
            <div key={s.key} className={cn('relative flex flex-col gap-1.5', wide && 'glass rounded-2xl p-5')}>
              {wide && s.key === 'conversations' && <Delta history={board.history} />}
              <dd data-stat={s.key} className="text-[40px] leading-none font-semibold tracking-[-0.03em] text-fg tabular-nums">
                {board.counts[s.key]}
              </dd>
              <dt className="text-[14px] text-fg-46">{s.label}</dt>
              {wide && s.key === 'conversations' && (
                <DotMatrixChart
                  values={board.history ?? []}
                  rows={6}
                  colsPerValue={2}
                  gapCols={1}
                  emptyColumns={23}
                  label={board.history ? `Conversations per week, last ${board.history.length} weeks` : 'Conversations per week: no history yet'}
                  className="mt-3"
                />
              )}
            </div>
          ))}
        </dl>
        <div className={cn('flex flex-col gap-2', wide && 'glass justify-between rounded-2xl p-5')}>
          <label htmlFor="top-objection" className="text-[13px] text-fg-46">
            Top objection
          </label>
          {editable ? (
            <div className="flex items-center gap-3">
              <input
                id="top-objection"
                value={text}
                maxLength={300}
                placeholder="What did you hear most this week?"
                onChange={(e) => {
                  setText(e.target.value)
                  setState('idle')
                }}
                onBlur={() => void save()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
                className="h-10 min-w-0 flex-1 rounded-lg bg-secondary px-3 text-[14px] text-fg outline-none placeholder:text-fg-24 focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span aria-live="polite" className="w-16 shrink-0 text-[12px] text-fg-46">
                {state === 'saving' ? 'Saving' : state === 'saved' ? 'Saved' : state === 'error' ? 'Not saved' : ''}
              </span>
            </div>
          ) : (
            <p id="top-objection" className={cn('text-[14px]', saved ? 'text-fg' : 'text-fg-46')}>
              {saved || 'Not written yet.'}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
