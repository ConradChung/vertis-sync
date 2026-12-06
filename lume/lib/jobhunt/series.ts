import type { DayPoint } from './contract'

export const SERIES_DAYS = 56
export const SERIES_TZ = 'America/Los_Angeles'

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: SERIES_TZ, year: 'numeric', month: '2-digit', day: '2-digit' })

/** YYYY-MM-DD of an instant on the owner's (Pacific) calendar. */
export function pacificDay(d: Date): string {
  return dayFmt.format(d)
}

/** Calendar arithmetic on YYYY-MM-DD strings (no time zone involved). */
function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/**
 * Daily counts of real events over the last 56 Pacific days, oldest first, ending today.
 * Days with no event are 0 (a real gap). Returns [] when no event falls in the window
 * (no history to draw): never invented points. Timestamps that do not parse are ignored.
 */
export function buildSeries(timestamps: (string | null | undefined)[], now: Date = new Date(), days = SERIES_DAYS): DayPoint[] {
  const today = pacificDay(now)
  const start = addDays(today, -(days - 1))
  const counts = new Map<string, number>()
  for (const t of timestamps) {
    if (!t) continue
    const d = new Date(t)
    if (Number.isNaN(d.getTime())) continue
    const day = pacificDay(d)
    if (day < start || day > today) continue
    counts.set(day, (counts.get(day) ?? 0) + 1)
  }
  if (counts.size === 0) return []
  return Array.from({ length: days }, (_, i) => {
    const day = addDays(start, i)
    return { day, value: counts.get(day) ?? 0 }
  })
}
