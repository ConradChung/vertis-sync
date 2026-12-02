import { cn } from '@/lib/utils'

export type DotMatrixChartProps = {
  /** One value per column group, oldest first. Never invented: pass real history or an empty array. */
  values: readonly number[]
  /** Which value is drawn in the accent colour (the current one by default; -1 for none). The current span shows lime: at least its base row of dots even when it is zero, as long as some other value is not; with no data at all it is the empty grid. */
  highlight?: number
  /** Dot rows (the height of the grid). */
  rows?: number
  /** Dot columns per value. */
  colsPerValue?: number
  /** Dot columns left empty between values. */
  gapCols?: number
  /** Columns shown when there are no values (the empty grid). */
  emptyColumns?: number
  /** Accessible description, e.g. "Conversations per week, last 8 weeks". */
  label: string
  className?: string
}

const PITCH = 8
const RADIUS = 2.25
const FADE_COLS = 4

/**
 * Lume's chart: a dot-matrix column chart. A fixed grid of small round dots,
 * each value a column group whose height in dots shows the value; muted dots
 * for most values, the accent (lime) for the current one (always lit), a faint dot
 * where the grid is empty, and the outer columns fading toward the edges (the
 * lime current span never fades). Plain SVG on theme tokens, no dependency (no maintained library draws
 * this; see the PR notes). With no data it shows the empty grid.
 */
export function DotMatrixChart({ values, highlight, rows = 8, colsPerValue = 3, gapCols = 1, emptyColumns = 24, label, className }: DotMatrixChartProps) {
  const n = values.length
  const hi = highlight ?? n - 1
  const stride = colsPerValue + gapCols
  const cols = n === 0 ? emptyColumns : n * stride - gapCols
  const max = Math.max(0, ...values.map((v) => (Number.isFinite(v) ? v : 0)))
  const filled = (v: number) => (max <= 0 || !(v > 0) ? 0 : Math.max(1, Math.round((v / max) * rows)))
  // The highlighted span keeps its base row lit even at zero, so the current period is always visible.
  // With no data at all (every value zero) nothing lights: the empty grid in the muted colour.
  const litRows = (v: number, isHi: boolean) => Math.max(filled(v), isHi && max > 0 ? 1 : 0)

  const dots: { x: number; y: number; state: 'on' | 'hi' | 'off'; o: number }[] = []
  for (let c = 0; c < cols; c++) {
    const vi = n === 0 ? -1 : Math.floor(c / stride)
    const inGap = n > 0 && c % stride >= colsPerValue
    const h = vi >= 0 && !inGap ? litRows(values[vi], vi === hi) : 0
    // The edge fade: columns within FADE_COLS of either end ramp from 25 % to full.
    const edge = Math.min(c, cols - 1 - c)
    const o = Math.min(1, 0.25 + (0.75 * edge) / FADE_COLS)
    for (let r = 0; r < rows; r++) {
      const on = r < h
      dots.push({ x: c * PITCH + PITCH / 2, y: (rows - 1 - r) * PITCH + PITCH / 2, state: on ? (vi === hi ? 'hi' : 'on') : 'off', o })
    }
  }
  const w = cols * PITCH
  const h = rows * PITCH
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet" className={cn('block h-auto w-full', className)}>
      {dots.map((d, i) => (
        <circle
          key={i}
          cx={d.x}
          cy={d.y}
          r={RADIUS}
          data-dot={d.state}
          fill={d.state === 'hi' ? 'var(--chart-point)' : d.state === 'on' ? 'var(--fg-46)' : 'var(--fg)'}
          fillOpacity={d.state === 'hi' ? 1 : d.state === 'off' ? 0.16 * d.o : d.o}
        />
      ))}
    </svg>
  )
}
