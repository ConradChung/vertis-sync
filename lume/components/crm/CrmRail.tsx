'use client'

import { DotMatrixChart } from '@/components/ui/dot-matrix-chart'
import { StageGlyph } from '@/components/ui/marks'
import { GlassCard } from '@/components/ui/glass-card'
import { isPilotStage, MAIN_LINE } from '@/lib/crm/stages'
import type { CrmBoardResponse } from '@/lib/crm/types'
import { cn } from '@/lib/utils'

const fmt = new Intl.NumberFormat('en-US')

/** One row of the rail: the label left, a tabular figure right. */
function Row({ label, value, muted, testId, stage }: { label: string; value: string; muted?: boolean; testId?: string; stage?: string }) {
  return (
    <div className="flex h-7 items-center justify-between gap-3 text-[13px]">
      <span className="flex min-w-0 items-center gap-2 text-fg-70">
        {stage && <StageGlyph stage={stage} />}
        <span className="truncate">{label}</span>
      </span>
      <span data-testid={testId} className={cn('font-medium tabular-nums', muted ? 'text-fg-46' : 'text-fg')}>
        {value}
      </span>
    </div>
  )
}

function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col">
      {title && <h3 className="mb-0.5 text-[13px] font-medium text-fg-46">{title}</h3>}
      {children}
    </section>
  )
}

/**
 * Left rail: one hairline panel of rows (stage counts: path to paid, main
 * line, side exits), the reply rate with its dot-matrix chart (14 owner-zone
 * days, with the last-7 vs prior-7 delta) and follow-ups due today.
 */
export function CrmRail({ data }: { data: CrmBoardResponse }) {
  const counts: Record<string, number> = {}
  for (const d of data.deals) counts[d.stage] = (counts[d.stage] ?? 0) + 1
  const total = data.deals.length
  const replied = data.deals.filter((d) => d.stage !== 'Contacted' && d.stage !== 'Bounced').length
  const rate = total ? Math.round((replied / total) * 1000) / 10 : null
  const last7 = data.replies_14d.slice(-7).reduce((a, b) => a + b, 0)
  const prev7 = data.replies_14d.slice(0, 7).reduce((a, b) => a + b, 0)
  const diff = last7 - prev7
  const main = data.stages.filter((s) => (MAIN_LINE as readonly string[]).includes(s.name))
  const pilot = data.stages.filter((s) => isPilotStage(s.name))
  const side = data.stages.filter((s) => !(MAIN_LINE as readonly string[]).includes(s.name) && !isPilotStage(s.name))

  const stageRow = (name: string) => <Row key={name} stage={name} label={name} value={fmt.format(counts[name] ?? 0)} muted={(counts[name] ?? 0) === 0} />
  return (
    <GlassCard size="sm" className="gap-5 px-4" aria-label="Pipeline summary">
      {pilot.length > 0 && <Section title="Path to paid">{pilot.map((s) => stageRow(s.name))}</Section>}
      <Section title="Stages">{main.map((s) => stageRow(s.name))}</Section>
      {side.length > 0 && <Section>{side.map((s) => stageRow(s.name))}</Section>}
      <Section title="Reply rate">
        <Row label={`${diff > 0 ? '+' : ''}${diff} replies vs prior 7d`} value={rate === null ? '—' : `${rate}%`} testId="crm-tile-value" />
        <DotMatrixChart values={data.replies_14d} rows={5} colsPerValue={1} gapCols={0} label={`Replies per day, last ${data.replies_14d.length} days`} className="mt-2" />
      </Section>
      <Section>
        <Row label="Follow-ups due" value={fmt.format(data.followups.length)} muted={data.followups.length === 0} />
        <p className="text-[12px] text-fg-46">{data.due_today} more later today</p>
      </Section>
    </GlassCard>
  )
}
