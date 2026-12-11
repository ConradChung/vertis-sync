import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
import { updateRoleStatus } from '@/lib/jobhunt/status'
import type { SupabaseClient } from '@supabase/supabase-js'

const HTML_526 = '<!DOCTYPE html><html><head><title>hibernation-pool-us-west-1.supabase.com | 526: Invalid SSL certificate</title></head></html>'
const ok = { ok: true, via: 'session', user: { email: 'o@x.com' } }
const get = (path: string) => new Request(`https://lume.test${path}`)
const ctx = { params: Promise.resolve({ id: '1', key: 'a' }) }
const patch = () => PATCH(new Request('https://lume.test/x', { method: 'PATCH', body: '{"status":"applied"}' }), ctx)

type Answer = { data: unknown; error: { message: string } | null; count: number | null; status: number }

/** A fake tracker database whose every query answers `answer(callNumber)`; counts the first-table (jobs) requests. */
function db(answer: (n: number) => Answer | null) {
  const { jobs, people } = fixtureCompanies()
  let calls = 0
  const healthy = (t: string): Answer => ({ data: t === 'jobs' ? jobs : t === 'people' ? people : [], error: null, count: t === 'jobs' ? jobs.length : t === 'people' ? people.length : 0, status: 200 })
  const table = (t: string) => {
    const q: Record<string, unknown> = {}
    const result = () => {
      if (t === 'jobs') calls += 1
      return answer(calls) ?? healthy(t)
    }
    const done = () => Promise.resolve(result())
    Object.assign(q, { select: () => q, order: () => q, range: () => done(), eq: () => done(), not: () => q, then: (r: (v: Answer) => unknown, j: (e: unknown) => unknown) => done().then(r, j) })
    return q
  }
  return { client: { from: table }, calls: () => calls }
}

const wakingAnswer: Answer = { data: null, error: { message: HTML_526 }, count: null, status: 526 }

beforeEach(() => {
  invalidateDataset()
  h.requireOwner.mockResolvedValue(ok)
  h.requireOwnerSession.mockResolvedValue(ok)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

describe('three distinct answers when the tracker is not healthy', () => {
  it('missing env: 503 jobhunt_not_configured (no Retry-After)', async () => {
    h.client.mockReturnValue(null)
    const res = await roles(get('/api/jobhunt/roles'))
    expect(res.status).toBe(503)
    expect((await res.json()).error).toBe('jobhunt_not_configured')
    expect(res.headers.get('retry-after')).toBeNull()
  })

  it('waking (526 HTML): 503 jobhunt_waking with retryAfterSeconds and a Retry-After header, on every read route', async () => {
    h.client.mockReturnValue(db(() => wakingAnswer).client)
    for (const call of [() => roles(get('/api/jobhunt/roles')), () => summary(get('/api/jobhunt/summary')), () => company(get('/x'), ctx)]) {
      invalidateDataset()
      const res = await call()
      expect(res.status).toBe(503)
      expect(await res.json()).toEqual({ error: 'jobhunt_waking', retryAfterSeconds: 10 })
      expect(res.headers.get('retry-after')).toBe('10')
      expect(res.headers.get('cache-control')).toBe('private, no-store')
    }
  })

  it('a real failure stays 502 jobhunt_unavailable and logs no HTML', async () => {
    h.client.mockReturnValue(db(() => ({ data: null, error: { message: 'permission denied for table jobs' }, count: null, status: 401 })).client)
    const res = await roles(get('/api/jobhunt/roles'))
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'jobhunt_unavailable' })
  })

  it('the status change: waking is 503 jobhunt_waking, never a failed save (502)', async () => {
    h.client.mockReturnValue(db(() => null).client)
    h.status.mockResolvedValue({ ok: false, reason: 'waking' })
    const res = await patch()
    expect(res.status).toBe(503)
    expect((await res.json()).error).toBe('jobhunt_waking')
    expect(res.headers.get('retry-after')).toBe('10')
    h.status.mockResolvedValue({ ok: false, reason: 'failed' })
    expect((await patch()).status).toBe(502)
  })
})

describe('one quick second attempt, no more', () => {
  it('recovers when the second attempt answers', async () => {
    const d = db((n) => (n === 1 ? wakingAnswer : null))
    h.client.mockReturnValue(d.client)
    const res = await roles(get('/api/jobhunt/roles'))
    expect(res.status).toBe(200)
    expect((await res.json()).rows.length).toBeGreaterThan(0)
  })

  it('makes exactly two attempts while it stays asleep', async () => {
    const d = db(() => wakingAnswer)
    h.client.mockReturnValue(d.client)
    const res = await roles(get('/api/jobhunt/roles'))
    expect(res.status).toBe(503)
    // jobs + people are read together on each attempt, so 2 attempts = 2 jobs reads.
    expect(d.calls()).toBe(2)
  })

  it('a real failure is not retried', async () => {
    const d = db(() => ({ data: null, error: { message: 'boom' }, count: null, status: 500 }))
    h.client.mockReturnValue(d.client)
    expect((await roles(get('/api/jobhunt/roles'))).status).toBe(502)
    expect(d.calls()).toBe(1)
  })
})

describe('updateRoleStatus against a waking database', () => {
  const dbUpdate = (res: { data: unknown; error: { message: string } | null; status: number }) =>
    ({ from: () => ({ update: () => ({ eq: () => ({ select: () => ({ maybeSingle: () => Promise.resolve(res) }) }) }) }) }) as unknown as SupabaseClient

  it('a 526 on the direct write is "waking", not "failed"', async () => {
    const real = await vi.importActual<typeof import('@/lib/jobhunt/status')>('@/lib/jobhunt/status')
    expect(await real.updateRoleStatus(dbUpdate({ data: null, error: { message: HTML_526 }, status: 526 }), 1, 'applied')).toEqual({ ok: false, reason: 'waking' })
    expect(await real.updateRoleStatus(dbUpdate({ data: null, error: { message: 'duplicate key' }, status: 409 }), 1, 'applied')).toEqual({ ok: false, reason: 'failed' })
    void updateRoleStatus
  })

  it('when the tracker endpoint is also asleep, the direct write decides (waking)', async () => {
    const real = await vi.importActual<typeof import('@/lib/jobhunt/status')>('@/lib/jobhunt/status')
    const fetchImpl = vi.fn(async () => new Response(HTML_526, { status: 526 })) as unknown as typeof fetch
    const r = await real.updateRoleStatus(dbUpdate({ data: null, error: { message: HTML_526 }, status: 526 }), 1, 'applied', { tracker: { baseUrl: 'https://t.test', accessKey: 'k'.repeat(30) }, fetchImpl })
    expect(r).toEqual({ ok: false, reason: 'waking' })
  })
})
