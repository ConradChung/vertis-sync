import { describe, expect, it } from 'vitest'
import { sizeBand, fitFlags, tierOf, fitTrack } from '@/lib/jobhunt/rules'
import { companyRow, companyRoles, companyDetail, personRow } from '@/lib/jobhunt/rows'
import { fixtureCompanies, job } from './fixtures'

const { companies } = fixtureCompanies()
const by = (name: string) => companies.find((c) => c.name === name)!

describe('size bands', () => {
  it('uses the owner bands, then the size text, then medium', () => {
    expect([sizeBand(29), sizeBand(30), sizeBand(100), sizeBand(101)]).toEqual(['small', 'medium', 'medium', 'large'])
    expect(sizeBand(null, '1,001-5,000 employees')).toBe('large')
    expect(sizeBand(null, '2-10')).toBe('small')
    expect(sizeBand(null, '11-50')).toBe('medium')
    expect(sizeBand(null, null)).toBe('medium')
  })
})

describe('fit flags and tiers', () => {
  it('maps tracks to tiers', () => {
    expect([tierOf(fitTrack('gtm_eng')), tierOf(fitTrack('sdr')), tierOf(fitTrack('revops')), tierOf(fitTrack('engineering'))]).toEqual([1, 2, 3, 0])
  })
  it('blocks dead postings, staffing agencies, seniors, immediate starts and non-US roles; warns on mid-level and other cities', () => {
    const msgs = (o: Parameters<typeof job>[0]) => fitFlags(job(o)).map((f) => `${f.level}:${f.code}`)
    expect(msgs({ liveness: 'dead' })).toContain('block:dead')
    expect(msgs({ company: 'Robert Half' })).toContain('block:staffing')
    expect(msgs({ seniority: 'senior' })).toContain('block:seniority')
    expect(msgs({ seniority: 'mid' })).toContain('warn:seniority')
    expect(msgs({ start_requirement: 'immediate' })).toContain('block:start')
    expect(msgs({ work_locations: ['London, UK'], work_mode: 'onsite' })).toContain('block:location')
    expect(msgs({ work_locations: ['Austin, TX'], work_mode: 'onsite' })).toContain('warn:location')
    expect(msgs({ category: null })).toEqual(['block:unclassified'])
  })
})

describe('row mapping', () => {
  it('puts passing companies in their tier with the primary role', () => {
    const a = companyRow(by('Alpha'))
    expect(a).toMatchObject({ company: { key: 'a', referral: true, size: 'small' }, category: { tier: 1, label: 'GTM Eng', basis: 'posting' }, fit: { level: 'passes', flags: [] }, peopleCount: 2, status: 'new', live: 'live' })
    expect(a.role.title).toBe('GTM Engineer')
    expect(companyRow(by('Gamma')).category).toMatchObject({ tier: 2, label: 'SDR/BDR' })
    expect(companyRow(by('Gamma')).status).toBe('applied')
    expect(companyRow(by('Delta')).category).toMatchObject({ tier: 3, label: 'RevOps' })
    expect(companyRow(by('Delta')).company.size).toBe('medium')
  })
  it('keeps passing mid-level roles with their flag text', () => {
    const b = companyRow(by('Beta'))
    expect(b.fit).toEqual({ level: 'passes', flags: ['Mid-level role'] })
    expect(b.company.size).toBe('large')
  })
  it('puts blocked companies in no tier and names the category', () => {
    const e = companyRow(by('Epsilon'))
    expect(e.category).toMatchObject({ tier: null, label: 'Engineering' })
    expect(e.fit.level).toBe('blocked')
    expect(companyRow(by('Zeta')).live).toBe('not_live')
    expect(companyRow(by('Robert Half')).status).toBe('not_a_fit')
  })
  it('judges each role on its own in the company detail', () => {
    const roles = companyRoles(by('Alpha'))
    expect(roles.map((r) => [r.role.title, r.category.tier, r.fit.level])).toEqual([['GTM Engineer', 1, 'passes'], ['Growth Engineer', null, 'blocked']])
  })
  it('title-only and low confidence classifications read as such', async () => {
    const { buildCompanies } = await import('@/lib/jobhunt/model')
    const row = (o: Parameters<typeof job>[0]) => companyRow(buildCompanies([job({ company_key: 'z', ...o })], [])[0])
    expect(row({ classify_title_only: 'true' }).category.basis).toBe('title_only')
    expect(row({ classify_method: 'title_guess', category_confidence: 'high' }).category.basis).toBe('title_only')
    expect(row({ category_confidence: 'low' }).category.basis).toBe('uncertain')
  })
})

describe('people in the company detail', () => {
  it('never carries an email or phone and maps note status', () => {
    const { companies: cs, people } = fixtureCompanies()
    const d = companyDetail(cs.find((c) => c.key === 'a')!, people.filter((p) => p.company_key === 'a').map((p, i) => ({ ...p, draft: i === 0 ? 'Hi Ada' : null, email: 'x@y.com', phone: '1' }) as never))
    expect(d.people[0].note).toBeNull() // recruiting sorts after alumni
    expect(JSON.stringify(d)).not.toMatch(/x@y\.com|phone/)
    expect(personRow({ ...people[0], draft: 'Hi', outreach_status: 'replied' }).note).toEqual({ text: 'Hi', status: 'sent' })
  })
  it('joins role notes as company notes', () => {
    const { companies: cs } = fixtureCompanies()
    expect(companyDetail(cs[0], []).notes).toBeNull()
    const c = cs.find((x) => x.key === 'a')!
    c.roles[0].notes = 'Met their CEO'
    expect(companyDetail(c, []).notes).toBe('GTM Engineer: Met their CEO')
  })
})
