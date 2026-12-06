import { describe, expect, it } from 'vitest'
import { DEFAULT_ROLE_FILTERS, type RoleFilters } from '@/lib/jobhunt/contract'
import { applyFilters, chipCounts } from '@/lib/jobhunt/filters'
import { parseRoleQuery } from '@/lib/jobhunt/query'
import { fixtureCompanies } from './fixtures'

const { companies } = fixtureCompanies()
const ALL: RoleFilters = { tier: 'all', fit: 'all', people: 'all', section: 'all', status: 'any', size: 'all', q: '' }
const names = (f: Partial<RoleFilters>) => applyFilters(companies, { ...ALL, ...f }).map((c) => c.name).sort()

describe('filters', () => {
  it('default is Tier 1 passes', () => {
    expect(applyFilters(companies, DEFAULT_ROLE_FILTERS).map((c) => c.name).sort()).toEqual(['Alpha', 'Beta'])
  })
  it('each group', () => {
    expect(names({ tier: 'tier2' })).toEqual(['Gamma'])
    expect(names({ tier: 'tier3' })).toEqual(['Delta'])
    expect(names({ tier: 'blocked' })).toEqual(['Epsilon', 'Robert Half', 'Zeta'])
    expect(names({ fit: 'passes' })).toEqual(['Alpha', 'Beta', 'Delta', 'Gamma'])
    expect(names({ fit: 'flagged' })).toEqual(['Epsilon', 'Robert Half', 'Zeta'])
    expect(names({ people: 'has' })).toEqual(['Alpha', 'Epsilon', 'Gamma'])
    expect(names({ people: 'none' })).toEqual(['Beta', 'Delta', 'Robert Half', 'Zeta'])
    expect(names({ section: 'referrals' })).toEqual(['Alpha', 'Beta'])
    expect(names({ section: 'main' })).toEqual(['Alpha', 'Delta', 'Epsilon', 'Gamma', 'Robert Half', 'Zeta'])
    expect(names({ size: 'small' })).toEqual(['Alpha', 'Epsilon', 'Zeta'])
  })
  it('status uses the furthest-along role and maps not_a_fit', () => {
    expect(names({ status: 'applied' })).toEqual(['Gamma'])
    expect(names({ status: 'interviewing' })).toEqual(['Delta'])
    expect(names({ status: 'not_a_fit' })).toEqual(['Robert Half'])
    expect(names({ status: 'new' })).toHaveLength(4)
  })
  it('search covers company, role, location and person', () => {
    expect(names({ q: 'alpha' })).toEqual(['Alpha'])
    expect(names({ q: 'growth engineer' })).toEqual(['Alpha'])
    expect(names({ q: 'ada lovelace' })).toEqual(['Alpha'])
    expect(names({ q: 'austin' })).toEqual([])
    expect(names({ q: 'new york' })).toHaveLength(7)
  })
})

describe('chip counts', () => {
  it('each group respects the others and replaces its own', () => {
    const c = chipCounts(companies, DEFAULT_ROLE_FILTERS)
    expect(c.fit).toEqual({ passes: 2, flagged: 0, all: 2 })
    expect(c.people).toEqual({ all: 2, none: 1, has: 1 })
    expect(c.section).toEqual({ all: 2, main: 1, referrals: 2 })
    expect(c.size).toEqual({ all: 2, small: 1, medium: 0, large: 1 })
    expect(c.status.any).toBe(2)
    expect(c.status.applied).toBe(0)
  })
  it('tier chips follow the tracker rule: Blocked switches fit to All, All keeps Passes', () => {
    const c = chipCounts(companies, DEFAULT_ROLE_FILTERS)
    expect(c.tier).toEqual({ tier1: 2, tier2: 1, tier3: 1, blocked: 3, all: 4 })
  })
  it('an empty tier under Passes counts under All, like the tracker', () => {
    const c = chipCounts(companies, { ...DEFAULT_ROLE_FILTERS, tier: 'tier3', status: 'applied' })
    expect(c.tier.tier2).toBe(1)
    expect(c.tier.tier1).toBe(0)
  })
  it('status chips count with the other filters', () => {
    const c = chipCounts(companies, { ...ALL, tier: 'tier2' })
    expect(c.status).toMatchObject({ any: 1, applied: 1, new: 0 })
  })
})

describe('query parsing', () => {
  const p = (s: string) => parseRoleQuery(new URLSearchParams(s), DEFAULT_ROLE_FILTERS)
  it('defaults, paging and limits', () => {
    expect(p('')).toEqual({ ok: true, filters: DEFAULT_ROLE_FILTERS, offset: 0, limit: 100 })
    expect(p('tier=all&fit=all&cursor=100&limit=9999&q=%20ada%20')).toMatchObject({ ok: true, offset: 100, limit: 200, filters: { tier: 'all', fit: 'all', q: 'ada' } })
  })
  it('rejects unknown values', () => {
    expect(p('tier=tier9')).toEqual({ ok: false, field: 'tier' })
    expect(p('status=not_fit')).toEqual({ ok: false, field: 'status' })
    expect(p('cursor=abc')).toEqual({ ok: false, field: 'cursor' })
    expect(p('limit=0')).toEqual({ ok: false, field: 'limit' })
    expect(p(`q=${'x'.repeat(101)}`)).toEqual({ ok: false, field: 'q' })
  })
})
