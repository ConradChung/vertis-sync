import { describe, expect, it } from 'vitest'
import { filtersToQuery, parseFilters, rolesApiUrl } from '@/components/jobhunt/filters'
import { DEFAULT_ROLE_FILTERS, type RoleFilters } from '@/lib/jobhunt/contract'

const parse = (qs: string) => parseFilters(new URLSearchParams(qs))

describe('filter state in the URL', () => {
  it('an empty query is the default view: Tier 1, passes', () => {
    expect(parse('')).toEqual(DEFAULT_ROLE_FILTERS)
    expect(filtersToQuery(DEFAULT_ROLE_FILTERS)).toBe('')
  })

  it('a sidebar tier link sets the tier and keeps the other defaults', () => {
    expect(parse('tier=tier2')).toEqual({ ...DEFAULT_ROLE_FILTERS, tier: 'tier2' })
  })

  it('round-trips every group and the search text', () => {
    const f: RoleFilters = { tier: 'blocked', fit: 'all', people: 'none', section: 'referrals', status: 'reached_out', size: 'large', q: 'revops nyc' }
    expect(parse(filtersToQuery(f))).toEqual(f)
    expect(parse(filtersToQuery({ ...f, tier: 'all' }))).toEqual({ ...f, tier: 'all' })
  })

  it('writes only what differs from the default', () => {
    expect(filtersToQuery({ ...DEFAULT_ROLE_FILTERS, fit: 'all' })).toBe('fit=all')
  })

  it('ignores unknown values instead of trusting them', () => {
    expect(parse('tier=nope&fit=%27%3B&status=hired&size=huge')).toEqual(DEFAULT_ROLE_FILTERS)
  })

  it('builds the roles route URL with every filter, the cursor and no owner key', () => {
    const url = rolesApiUrl({ ...DEFAULT_ROLE_FILTERS, q: 'a b' }, 'abc')
    expect(url.startsWith('/api/jobhunt/roles?')).toBe(true)
    const p = new URL(url, 'http://x').searchParams
    expect([p.get('tier'), p.get('fit'), p.get('people'), p.get('section'), p.get('status'), p.get('size'), p.get('q'), p.get('cursor')]).toEqual(['tier1', 'passes', 'all', 'all', 'any', 'all', 'a b', 'abc'])
    expect(url).not.toMatch(/key/i)
  })
})
