import { beforeEach, describe, expect, it, vi } from 'vitest'
import { updateRoleStatus } from '@/lib/jobhunt/status'
import { contractStatus, dbStatus } from '@/lib/jobhunt/status-map'

function fakeDb(result: { data: unknown; error: unknown }) {
  const chain = { update: vi.fn(), eq: vi.fn(), select: vi.fn(), maybeSingle: vi.fn() }
  chain.update.mockReturnValue(chain)
  chain.eq.mockReturnValue(chain)
  chain.select.mockReturnValue(chain)
  chain.maybeSingle.mockResolvedValue(result)
  const from = vi.fn(() => chain)
  return { db: { from } as never, from, chain }
}

describe('status mapping', () => {
  it('translates not_a_fit both ways and falls back to new', () => {
    expect(dbStatus('not_a_fit')).toBe('not_fit')
    expect(contractStatus('not_fit')).toBe('not_a_fit')
    expect(contractStatus('weird')).toBe('new')
    expect(contractStatus('offer')).toBe('offer')
  })
})

describe('updateRoleStatus', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('writes only the status column without the tracker endpoint', async () => {
    const { db, from, chain } = fakeDb({ data: { id: 7, status: 'not_fit', status_changed_at: '2026-12-06T10:00:00Z' }, error: null })
    const r = await updateRoleStatus(db, 7, 'not_a_fit')
    expect(from).toHaveBeenCalledWith('jobs')
    expect(chain.update).toHaveBeenCalledWith({ status: 'not_fit' })
    expect(chain.eq).toHaveBeenCalledWith('id', 7)
    expect(r).toEqual({ ok: true, id: '7', status: 'not_a_fit', statusChangedAt: '2026-12-06T10:00:00Z', via: 'database' })
  })

  it('reports a missing row and a database failure', async () => {
    expect(await updateRoleStatus(fakeDb({ data: null, error: null }).db, 9, 'applied')).toEqual({ ok: false, reason: 'not_found' })
    expect(await updateRoleStatus(fakeDb({ data: null, error: { message: 'boom' } }).db, 9, 'applied')).toEqual({ ok: false, reason: 'failed' })
  })

  it('prefers the tracker endpoint, sending the access key as its cookie', async () => {
    const { from } = fakeDb({ data: null, error: null })
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: 7, status: 'applied', status_changed_at: 't' }), { status: 200 }))
    const r = await updateRoleStatus({ from } as never, 7, 'applied', { tracker: { baseUrl: 'https://tracker.test', accessKey: 'k'.repeat(30) }, fetchImpl: fetchImpl as never })
    expect(r).toMatchObject({ ok: true, via: 'tracker', status: 'applied' })
    expect(from).not.toHaveBeenCalled()
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://tracker.test/api/jobs/7')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body as string)).toEqual({ status: 'applied' })
    expect((init.headers as Record<string, string>).cookie).toBe(`jh_access=${'k'.repeat(30)}`)
  })

  it('falls back to the direct write when the tracker call fails, but not on 404', async () => {
    const tracker = { baseUrl: 'https://tracker.test', accessKey: 'k'.repeat(30) }
    const a = fakeDb({ data: { id: 7, status: 'applied', status_changed_at: null }, error: null })
    const down = vi.fn(async () => new Response('x', { status: 403 }))
    expect(await updateRoleStatus(a.db, 7, 'applied', { tracker, fetchImpl: down as never })).toMatchObject({ ok: true, via: 'database' })
    const b = fakeDb({ data: { id: 7 }, error: null })
    const gone = vi.fn(async () => new Response('x', { status: 404 }))
    expect(await updateRoleStatus(b.db, 7, 'applied', { tracker, fetchImpl: gone as never })).toEqual({ ok: false, reason: 'not_found' })
    expect(b.from).not.toHaveBeenCalled()
    const c = fakeDb({ data: { id: 7, status: 'applied', status_changed_at: null }, error: null })
    const throws = vi.fn(async () => { throw new Error('net') })
    expect(await updateRoleStatus(c.db, 7, 'applied', { tracker, fetchImpl: throws as never })).toMatchObject({ via: 'database' })
  })
})
