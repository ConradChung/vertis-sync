import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ requireOwner: vi.fn(), loadLive: vi.fn() }))
vi.mock('@/lib/auth/guards', () => ({ requireOwner: h.requireOwner }))
vi.mock('@/lib/live/store', () => ({ loadLive: h.loadLive }))

import { NextResponse } from 'next/server'
import { GET } from '@/app/api/live/route'
import { DbError } from '@/lib/db/service'

const pass = { ok: true, via: 'session', user: {} }
const req = () => new Request('http://localhost/api/live')

beforeEach(() => {
  h.requireOwner.mockReset()
  h.loadLive.mockReset()
  h.requireOwner.mockResolvedValue(pass)
  h.loadLive.mockResolvedValue({ now: 1, since: 0, rings: [], bridges: [], events: [], caps: {}, pilot: { started: 0, day10: 0, day25: 0 } })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('GET /api/live', () => {
  it('refuses a signed-out request and reads nothing', async () => {
    h.requireOwner.mockResolvedValue({ ok: false, response: NextResponse.json({ error: 'unauthenticated' }, { status: 401 }) })
    const res = await GET(req())
    expect(res.status).toBe(401)
    expect(h.loadLive).not.toHaveBeenCalled()
  })

  it('refuses a portal (client) user, who is not the owner, and reads nothing', async () => {
    h.requireOwner.mockResolvedValue({ ok: false, response: NextResponse.json({ error: 'forbidden' }, { status: 403 }) })
    const res = await GET(req())
    expect(res.status).toBe(403)
    expect(h.loadLive).not.toHaveBeenCalled()
  })

  it('serves the owner the picture, uncached', async () => {
    const res = await GET(req())
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toMatchObject({ rings: [], pilot: { started: 0 } })
  })

  it('a database failure is a clean error, not a crash', async () => {
    h.loadLive.mockRejectedValue(new DbError('live.deals', { message: 'boom', code: 'x', details: '', hint: '' } as never))
    const res = await GET(req())
    expect(res.status).toBeGreaterThanOrEqual(500)
  })
})
