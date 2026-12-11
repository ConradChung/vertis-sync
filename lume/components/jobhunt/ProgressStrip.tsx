import { WakingNote } from '@/components/jobhunt/waking'
import { DotMatrixChart } from '@/components/ui/dot-matrix-chart'
import { usd } from '@/components/jobhunt/format'
import { PROGRESS_LABEL, PROGRESS_METRICS, type ProgressMetric, type ProgressStat, type SummaryResponse } from '@/lib/jobhunt/contract'

/** The days of history each chart draws (the contract's series length). */
const DAYS = 56

/** "Spend $14.33 · Exa $7.75 · Claude $6.58": one quiet line, not a card. */
export function spendLine(spend: SummaryResponse['spend']): string | null {
  if (!spend) return null
  return ['Spend ' + usd(spend.total), ...spend.parts.map((p) => `${p.label} ${usd(p.usd)}`)].join(' · ')
}

/**
 * The progress strip: one row of six uniform stat cards in the contract's
 * order, each a Today stat card (tabular figure, quiet label, one detail line,
 * dot-matrix chart). The detail row is always reserved so every card shares
 * its y positions. `summary` undefined means loading or unavailable: the same
 * six cards with a dash and the empty grid.
 */
export function ProgressStrip({ summary, state = summary ? 'ok' : 'loading', onRetry }: { summary: SummaryResponse | undefined; state?: 'ok' | 'loading' | 'waking' | 'failed'; onRetry?: () => void }) {
  const byMetric = new Map<ProgressMetric, ProgressStat>((summary?.stats ?? []).map((s) => [s.metric, s]))
  const line = spendLine(summary?.spend ?? null)
  return (
    <section aria-label="Progress" className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-[13px] font-medium text-fg-46">Progress</h2>
        {state === 'waking' && <WakingNote className="flex min-w-0 items-center gap-2 text-[13px] text-fg-46" />}
        {state === 'failed' && (
          <span data-failed className="flex items-center gap-3 text-[13px] text-fg-46">
            Progress could not load.
            {onRetry && (
              <button type="button" onClick={onRetry} className="h-7 rounded-lg bg-secondary px-2.5 text-fg outline-none hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring">
                Retry
              </button>
            )}
          </span>
        )}
        {line && (
          <span data-spend className="truncate text-[13px] text-fg-46 tabular-nums">
            {line}
          </span>
        )}
      </div>
      <dl className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {PROGRESS_METRICS.map((metric) => {
          const stat = byMetric.get(metric)
          const label = PROGRESS_LABEL[metric]
          const series = stat?.series ?? []
          const hasSeries = series.length > 0
          return (
            // Fixed slots (figure, label, detail, chart) so the cards in this row share every y position.
            <div key={metric} data-card="stat" data-metric={metric} className="glass relative grid grid-rows-[32px_16px_16px_auto] content-start gap-y-1 rounded-2xl p-3 sm:p-4">
              <dd data-stat={metric} className="text-[32px] leading-8 font-semibold tracking-[-0.03em] text-fg tabular-nums">
                {stat ? stat.value : '–'}
              </dd>
              <dt className="truncate text-[12px] leading-4 text-fg-46">{label}</dt>
              <p data-detail className="truncate text-[12px] leading-4 text-fg-46 tabular-nums" title={stat?.detail ?? undefined}>
                {stat?.detail ?? (state === 'waking' ? 'Waking up' : '')}
              </p>
              <DotMatrixChart
                values={series.map((p) => p.value)}
                rows={6}
                colsPerValue={1}
                gapCols={0}
                emptyColumns={DAYS}
                label={hasSeries ? `${label} per day, last ${series.length} days` : `${label} per day: no history yet`}
                className="mt-2"
              />
            </div>
          )
        })}
      </dl>
    </section>
  )
}
