import { describe, expect, it } from 'vitest'
import { countdown, nextRun, parseCron, runsBetween } from '@/lib/live/cron'

const utc = (s: string) => Date.parse(s + 'Z')

describe('parseCron', () => {
  it('reads the fields the jobs use and rejects the rest', () => {
    expect(parseCron('5,35 * * * *')?.minute).toEqual(new Set([5, 35]))
    expect(parseCron('*/15 * * * *')?.minute).toEqual(new Set([0, 15, 30, 45]))
    expect(parseCron('30 13,14 * * 2-4')?.dow).toEqual(new Set([2, 3, 4]))
    expect(parseCron('nonsense')).toBeNull()
    expect(parseCron('* * * *')).toBeNull()
  })
})

describe('nextRun: the countdown to the next scheduled run', () => {
  it('the signal tick runs at :05 and :35', () => {
    expect(nextRun('5,35 * * * *', utc('2026-12-02T09:20:00'))).toBe(utc('2026-12-02T09:35:00'))
    expect(nextRun('5,35 * * * *', utc('2026-12-02T09:35:00'))).toBe(utc('2026-12-02T10:05:00'))
  })

  it('the hiring tick runs at :15 and :45', () => {
    expect(nextRun('15,45 * * * *', utc('2026-12-02T09:20:00'))).toBe(utc('2026-12-02T09:45:00'))
  })

  it('content runs Tuesday to Thursday at 13:30 and 14:30', () => {
    // Wed 2 Dec 2026 09:20 → the same day at 13:30.
    expect(nextRun('30 13,14 * * 2-4', utc('2026-12-02T09:20:00'))).toBe(utc('2026-12-02T13:30:00'))
    // Thu 14:31 → the next Tuesday (8 Dec).
    expect(nextRun('30 13,14 * * 2-4', utc('2026-12-03T14:31:00'))).toBe(utc('2026-12-08T13:30:00'))
  })

  it('every 15 minutes, daily at a fixed time, and hourly at :17', () => {
    expect(nextRun('*/15 * * * *', utc('2026-12-02T09:16:00'))).toBe(utc('2026-12-02T09:30:00'))
    expect(nextRun('0 13 * * *', utc('2026-12-02T13:00:00'))).toBe(utc('2026-12-03T13:00:00'))
    expect(nextRun('17 * * * *', utc('2026-12-02T09:20:00'))).toBe(utc('2026-12-02T10:17:00'))
  })

  it('an invalid expression has no next run', () => {
    expect(nextRun('bad', Date.now())).toBeNull()
  })
})

describe('runsBetween', () => {
  it('lists every run in (from, to], oldest first', () => {
    const runs = runsBetween('5,35 * * * *', utc('2026-12-02T08:00:00'), utc('2026-12-02T10:00:00'))
    expect(runs).toEqual([utc('2026-12-02T08:05:00'), utc('2026-12-02T08:35:00'), utc('2026-12-02T09:05:00'), utc('2026-12-02T09:35:00')])
  })

  it('a week of the signal tick is 336 runs', () => {
    expect(runsBetween('5,35 * * * *', utc('2026-11-25T00:00:00'), utc('2026-12-02T00:00:00'))).toHaveLength(336)
  })

  it('content gen runs six times between Tuesday and Thursday', () => {
    expect(runsBetween('30 13,14 * * 2-4', utc('2026-11-30T00:00:00'), utc('2026-12-07T00:00:00'))).toHaveLength(6)
  })
})

describe('countdown', () => {
  const now = utc('2026-12-02T09:00:00')
  it('reads as seconds, minutes, hours and days', () => {
    expect(countdown(now + 30_000, now)).toBe('in 30s')
    expect(countdown(now + 12 * 60_000, now)).toBe('in 12 min')
    expect(countdown(now + (3 * 60 + 5) * 60_000, now)).toBe('in 3 h 5 min')
    expect(countdown(now + 50 * 3_600_000, now)).toBe('in 2 d 2 h')
    expect(countdown(null, now)).toBe('—')
  })
})
