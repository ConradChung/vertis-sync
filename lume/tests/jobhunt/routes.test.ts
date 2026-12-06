import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'
import { fixtureCompanies } from './fixtures'

const h = vi.hoisted(() => ({ requireOwner: vi.fn(), requireOwnerSession: vi.fn(), client: vi.fn(), status: vi.fn() }))
vi.mock('@/lib/auth/guards', () => ({ requireOwner: h.requireOwner, requireOwnerSession: h.requireOwnerSession }))
vi.mock('@/lib/jobhunt/client', () => ({ getJobhuntClient: h.client }))
vi.mock('@/lib/jobhunt/status', async (orig) => ({ ...(await orig<typeof import('@/lib/jobhunt/status')>()), updateRoleStatus: h.status }))

import { GET as roles } from '@/app/api/jobhunt/roles/route'
import { PATCH } from '@/app/api/jobhunt/roles/[id]/route'
import { GET as company } from '@/app/api/jobhunt/companies/[key]/route'
import { GET as summary } from '@/app/api/jobhunt/summary/route'
import { invalidateDataset } from '@/lib/jobhunt/load'

const refuse = (status: number) => ({ ok: false, response: NextResponse.json({ error: status === 401 ? 'unauthenticated' : 'forbidden' }, { status }) })
const ok = { ok: true, via: 'session', user: { email: 'o@x.com' } }
const get = (path: string) => new Request(`https://lume.test${path}`)

function fakeDb() {
  const { jobs, people } = fixtureCompanies()
  const table = (rows: unknown[]) => {
    const q: Record<string, unknown> = {}
    const done = Promise.resolve({ data: rows, error: null, count: rows.length })
    Object.assign(q, { select: () => q, order: () => q, range: () => done, eq: (_c: string, v: string) => Promise.resolve({ data: (rows as { company_key: string }[]).filter((r) => r.company_key === v), error: null, count: null }), not: () => q, then: done.then.bind(done) })
    return q
  }
  return { from: (t: string) => table(t === 'jobs' ? jobs : t === 'people' ? people : []) }
}

beforeEach(() => {
  invalidateDataset()
  h.requireOwner.mockResolvedValue(ok)
  h.requireOwnerSession.mockResolvedValue(ok)
  h.client.mockReturnValue(fakeDb())
})
afterEach(() => vi.clearAllMocks())

describe('auth refusal', () => {
  it.each([401, 403])('refuses a %s caller (signed out / client portal) on every route before touching the tracker', async (status) => {
    h.requireOwner.mockResolvedValue(refuse(status))
    h.requireOwnerSession.mockResolvedValue(refuse(status))
    const ctx = { params: Promise.resolve({ id: '1', key: 'a' }) }
    const res = [await roles(get('/api/jobhunt/roles')), await summary(get('/api/jobhunt/summary')), await company(get('/x'), ctx), await PATCH(new Request('https://lume.test/x', { method: 'PATCH', body: '{"status":"applied"}' }), ctx)]
    expect(res.map((r) => r.status)).toEqual([status, status, status, status])
    expect(h.client).not.toHaveBeenCalled()
    expect(h.status).not.toHaveBeenCalled()
  })
})

describe('missing env', () => {
  it('answers 503 with a clear message and nothing else', async () => {
    h.client.mockReturnValue(null)
    const ctx = { params: Promise.resolve({ id: '1', key: 'a' }) }
    for (const res of [await roles(get('/api/jobhunt/roles')), await summary(get('/api/jobhunt/summary')), await company(get('/x'), ctx), await PATCH(new Request('https://lume.test/x', { method: 'PATCH', body: '{"status":"applied"}' }), ctx)]) {
      expect(res.status).toBe(503)
      const body = await res.json()
      expect(body.error).toBe('jobhunt_not_configured')
      expect(body.message).toMatch(/JOBHUNT_SUPABASE_URL/)
    }
  })
})

describe('GET /api/jobhunt/roles', () => {
  it('returns rows, counts and totals with the default filters, privately', async () => {
    const res = await roles(get('/api/jobhunt/roles'))
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    const body = await res.json()
    expect(body.rows.map((r: { company: { name: string } }) => r.company.name).sort()).toEqual(['Alpha', 'Beta'])
    expect(body).toMatchObject({ shown: 2, total: 8 - 1, nextCursor: null })
    expect(body.counts.tier).toEqual({ tier1: 2, tier2: 1, tier3: 1, blocked: 3, all: 4 })
  })
  it('pages with an opaque cursor', async () => {
    const a = await (await roles(get('/api/jobhunt/roles?tier=all&fit=all&limit=3'))).json()
    expect(a.rows).toHaveLength(3)
    expect(a.nextCursor).toBe('3')
    const b = await (await roles(get(`/api/jobhunt/roles?tier=all&fit=all&limit=3&cursor=${a.nextCursor}`))).json()
    expect(b.rows).toHaveLength(3)
    expect(b.nextCursor).toBe('6')
    const c = await (await roles(get('/api/jobhunt/roles?tier=all&fit=all&limit=3&cursor=6'))).json()
    expect(c.rows).toHaveLength(1)
    expect(c.nextCursor).toBeNull()
    expect(new Set([...a.rows, ...b.rows, ...c.rows].map((r: { id: string }) => r.id)).size).toBe(7)
  })
  it('rejects a bad filter', async () => {
    expect((await roles(get('/api/jobhunt/roles?tier=nope'))).status).toBe(400)
  })
  it('hides tracker errors behind a 502', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    h.client.mockReturnValue({ from: () => ({ select: () => ({ order: () => ({ range: async () => ({ data: null, error: { message: 'secret row text' }, count: null }) }) }) }) })
    const res = await roles(get('/api/jobhunt/roles'))
    expect(res.status).toBe(502)
    expect(JSON.stringify(await res.json())).not.toMatch(/secret/)
  })
})

describe('GET /api/jobhunt/companies/[key]', () => {
  it('404s an unknown company', async () => {
    expect((await company(get('/x'), { params: Promise.resolve({ key: 'nope' }) })).status).toBe(404)
  })
  it('returns roles, people and no contact details', async () => {
    const res = await company(get('/x'), { params: Promise.resolve({ key: 'a' }) })
    const body = await res.json()
    expect(body.name).toBe('Alpha')
    expect(body.roles).toHaveLength(2)
    expect(body.people.length).toBe(2)
    expect(JSON.stringify(body)).not.toMatch(/email|phone/i)
  })
})

describe('PATCH /api/jobhunt/roles/[id]', () => {
  const patch = (id: string, body: unknown) => PATCH(new Request('https://lume.test/x', { method: 'PATCH', body: JSON.stringify(body) }), { params: Promise.resolve({ id }) })
  it('needs the owner session, not the agent bearer', async () => {
    h.status.mockResolvedValue({ ok: true, id: '4', status: 'applied', statusChangedAt: null, via: 'database' })
    await patch('4', { status: 'applied' })
    expect(h.requireOwnerSession).toHaveBeenCalled()
    expect(h.requireOwner).not.toHaveBeenCalled()
  })
  it('updates the status', async () => {
    h.status.mockResolvedValue({ ok: true, id: '4', status: 'applied', statusChangedAt: '2026-12-06T00:00:00Z', via: 'database' })
    const res = await patch('4', { status: 'applied' })
    expect(await res.json()).toEqual({ id: '4', status: 'applied', statusChangedAt: '2026-12-06T00:00:00Z' })
    expect(h.status.mock.calls[0].slice(1, 3)).toEqual([4, 'applied'])
  })
  it('validates id and body, and maps a missing role to 404', async () => {
    expect((await patch('abc', { status: 'applied' })).status).toBe(400)
    expect((await patch('4', { status: 'not_fit' })).status).toBe(400)
    expect((await patch('4', { status: 'applied', extra: 1 })).status).toBe(400)
    h.status.mockResolvedValue({ ok: false, reason: 'not_found' })
    expect((await patch('4', { status: 'applied' })).status).toBe(404)
  })
})

describe('GET /api/jobhunt/summary', () => {
  it('returns six stats', async () => {
    const db = fakeDb()
    h.client.mockReturnValue({ from: (t: string) => ((t === 'jobs' || t === 'people') ? db.from(t) : db.from(t)) })
    const res = await summary(get('/api/jobhunt/summary'))
    expect(res.status).toBe(200)
    expect((await res.json()).stats).toHaveLength(6)
  })
})
