/**
 * A small cron-expression reader (pure): the five fields pg_cron jobs here use
 * (numbers, lists, ranges, a star, and a star with a step), evaluated in UTC like the database.
 */
type Field = Set<number>

function parseField(src: string, min: number, max: number): Field {
  const out = new Set<number>()
  for (const part of src.split(',')) {
    const [range, stepStr] = part.split('/')
    const step = stepStr ? Number(stepStr) : 1
    let lo = min
    let hi = max
    if (range !== '*') {
      const [a, b] = range.split('-')
      lo = Number(a)
      hi = b === undefined ? (stepStr ? max : lo) : Number(b)
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || !Number.isFinite(step) || step < 1) continue
    for (let v = lo; v <= hi; v += step) out.add(v)
  }
  return out
}

export interface ParsedCron {
  minute: Field
  hour: Field
  dom: Field
  month: Field
  dow: Field
  domStar: boolean
  dowStar: boolean
}

export function parseCron(expr: string): ParsedCron | null {
  const f = expr.trim().split(/\s+/)
  if (f.length !== 5) return null
  const dow = parseField(f[4], 0, 7)
  if (dow.has(7)) dow.add(0)
  const p: ParsedCron = { minute: parseField(f[0], 0, 59), hour: parseField(f[1], 0, 23), dom: parseField(f[2], 1, 31), month: parseField(f[3], 1, 12), dow, domStar: f[2] === '*', dowStar: f[4] === '*' }
  return p.minute.size && p.hour.size && p.dom.size && p.month.size && p.dow.size ? p : null
}

const dayMatches = (p: ParsedCron, d: Date) => {
  const dom = p.dom.has(d.getUTCDate())
  const dow = p.dow.has(d.getUTCDay())
  // Standard cron: when both day fields are restricted either may match.
  const day = p.domStar || p.dowStar ? dom && dow : dom || dow
  return day && p.month.has(d.getUTCMonth() + 1)
}

/** Every run time in (from, to], as epoch ms, oldest first (capped). */
export function runsBetween(expr: string, from: number, to: number, cap = 2000): number[] {
  const p = parseCron(expr)
  if (!p || to <= from) return []
  const out: number[] = []
  const hours = [...p.hour].sort((a, b) => a - b)
  const minutes = [...p.minute].sort((a, b) => a - b)
  const start = new Date(from)
  const day = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
  for (let d = day; d <= to && out.length < cap; d += 86_400_000) {
    if (!dayMatches(p, new Date(d))) continue
    for (const h of hours) for (const m of minutes) {
      const t = d + h * 3_600_000 + m * 60_000
      if (t > from && t <= to) out.push(t)
    }
  }
  return out
}

/** The next run after `from` (epoch ms), or null when none within 400 days. */
export function nextRun(expr: string, from: number): number | null {
  if (!parseCron(expr)) return null
  for (let span = 2; span <= 400; span *= 4) {
    const runs = runsBetween(expr, from, from + span * 86_400_000, 1)
    if (runs.length) return runs[0]
  }
  return null
}

/** "in 12 min", "in 3 h 5 min", "in 2 d", for a countdown. */
export function countdown(next: number | null, now: number): string {
  if (next === null) return '—'
  const s = Math.max(0, Math.round((next - now) / 1000))
  if (s < 60) return `in ${s}s`
  const m = Math.round(s / 60)
  if (m < 60) return `in ${m} min`
  const h = Math.floor(m / 60)
  if (h < 24) return `in ${h} h${m % 60 ? ` ${m % 60} min` : ''}`
  const d = Math.floor(h / 24)
  return `in ${d} d${h % 24 ? ` ${h % 24} h` : ''}`
}
