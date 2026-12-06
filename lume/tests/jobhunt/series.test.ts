import { describe, expect, it } from 'vitest'
import { buildSeries, pacificDay } from '@/lib/jobhunt/series'
import { buildSummary } from '@/lib/jobhunt/summary'
import { PROGRESS_METRICS } from '@/lib/jobhunt/contract'
import { fixtureCompanies } from './fixtures'

const NOW = new Date('2026-12-06T09:00:00Z') // 01:00 PST on the 6th

describe('buildSeries', () => {
  it('is empty with no history, in-window events or valid timestamps', () => {
    expect(buildSeries([], NOW)).toEqual([])
    expect(buildSeries([null, undefined, 'garbage'], NOW)).toEqual([])
    expect(buildSeries(['2026-01-01T00:00:00Z'], NOW)).toEqual([])
  })
  it('returns 56 Pacific days oldest first with real gaps as zero', () => {
    const s = buildSeries(['2026-12-05T10:00:00Z', '2026-12-05T11:00:00Z', '2026-11-20T18:00:00Z'], NOW)
    expect(s).toHaveLength(56)
    expect(s[0].day).toBe('2026-10-12')
    expect(s[55]).toEqual({ day: '2026-12-06', value: 0 })
    expect(s.find((p) => p.day === '2026-12-05')!.value).toBe(2)
    expect(s.find((p) => p.day === '2026-11-20')!.value).toBe(1)
    expect(s.reduce((n, p) => n + p.value, 0)).toBe(3)
  })
  it('buckets by Pacific day, not UTC', () => {
    expect(pacificDay(new Date('2026-12-06T07:30:00Z'))).toBe('2026-12-05')
    const s = buildSeries(['2026-12-06T07:30:00Z'], NOW)
    expect(s.find((p) => p.value)!.day).toBe('2026-12-05')
    // across the DST change (Nov 1, 2026): 07:30Z is 00:30 PDT on Nov 1 but 23:30 PST on Oct 31 after
    expect(pacificDay(new Date('2026-11-01T07:30:00Z'))).toBe('2026-11-01')
    expect(pacificDay(new Date('2026-11-02T07:30:00Z'))).toBe('2026-11-01')
  })
  it('ignores future events', () => {
    expect(buildSeries(['2027-01-01T00:00:00Z'], NOW)).toEqual([])
  })
})

describe('buildSummary', () => {
  it('six stats in order, with real series only where timestamps exist', () => {
    const d = fixtureCompanies()
    const s = buildSummary({ ...d }, { drafted: 3, exported: 1, exa: 1.234 }, NOW)
    expect(s.stats.map((x) => x.metric)).toEqual([...PROGRESS_METRICS])
    const m = Object.fromEntries(s.stats.map((x) => [x.metric, x]))
    expect(m.ready_to_send).toMatchObject({ value: 2, detail: 'T1 1 · T2 1 · T3 0', series: [] })
    expect(m.contacted).toMatchObject({ value: 1, detail: '3 drafted · 1 exported' })
    expect(m.contacted.series.find((p) => p.value)).toEqual({ day: '2026-12-01', value: 1 })
    expect(m.replied).toMatchObject({ value: 0, series: [] })
    expect(m.applied.value).toBe(1)
    expect(m.applied.series).toEqual([]) // status_changed_at is null in the fixture
    expect(m.interviewing).toMatchObject({ value: 1, detail: '0 offer' })
    expect(m.roles_added.value).toBe(8)
    expect(m.roles_added.series).toHaveLength(56)
    expect(s.spend?.parts.map((p) => p.label)).toEqual(['Exa', 'Claude'])
    expect(s.spend?.parts[0].usd).toBe(1.23)
    expect(s.updatedAt).toBe('2026-11-22T10:00:00.000Z')
  })
})
