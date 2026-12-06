import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'

const h = vi.hoisted(() => ({ requireOwner: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/auth/guards', () => ({ requireOwner: h.requireOwner }))

import { GET } from '@/app/jobhunt/open/route'
import { DEFAULT_JOBHUNT_URL, jobhuntBase, jobhuntTarget } from '@/lib/jobhunt/url'
import { SIDEBAR, JOBHUNT } from '@/components/shell/nav'

const KEY = 'sekret-key-value-123'
const call = (to?: string) => GET(new Request(`https://lume.test/jobhunt/open${to === undefined ? '' : `?to=${encodeURIComponent(to)}`}`))
const owner = () => h.requireOwner.mockResolvedValue({ ok: true, via: 'session', user: { email: 'o@x.com' } })

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  h.requireOwner.mockReset()
})

describe('/jobhunt/open', () => {
  it('refuses signed-out and non-owner (portal) sessions and never redirects them', async () => {
    vi.stubEnv('JOBHUNT_ACCESS_KEY', KEY)
    h.requireOwner.mockResolvedValue({ ok: false, response: NextResponse.json({ error: 'unauthenticated' }, { status: 401 }) })
    let res = await call('/')
    expect(res.status).toBe(401)
    expect(res.headers.get('location')).toBeNull()
    h.requireOwner.mockResolvedValue({ ok: false, response: NextResponse.json({ error: 'forbidden' }, { status: 403 }) })
    res = await call('/')
    expect(res.status).toBe(403)
    expect(res.headers.get('location')).toBeNull()
    expect(JSON.stringify(await res.json())).not.toContain(KEY)
  })

  it('refuses an internal-bearer owner (session only)', async () => {
    h.requireOwner.mockResolvedValue({ ok: true, via: 'internal', user: null })
    expect((await call('/')).status).toBe(403)
  })

  it('uses the private /k/ link when the key is set, with no destination', async () => {
    owner()
    vi.stubEnv('JOBHUNT_ACCESS_KEY', KEY)
    const res = await call('/companies')
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe(`${DEFAULT_JOBHUNT_URL}/k/${KEY}`)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(res.headers.get('referrer-policy')).toBe('no-referrer')
  })

  it('uses the plain tracker URL (with the path) when the key is not set, honouring JOBHUNT_URL', async () => {
    owner()
    expect((await call('/')).headers.get('location')).toBe(`${DEFAULT_JOBHUNT_URL}/`)
    vi.stubEnv('JOBHUNT_URL', 'https://tracker.example.com/ignored/path')
    expect((await call('/?open=abc')).headers.get('location')).toBe('https://tracker.example.com/?open=abc')
    vi.stubEnv('JOBHUNT_ACCESS_KEY', '   ')
    expect((await call()).headers.get('location')).toBe('https://tracker.example.com/')
  })

  it.each(['https://evil.test/', '//evil.test', '/\\evil.test', 'javascript:alert(1)', '/a@b', 'x'.repeat(300)])('rejects destination %s', async (to) => {
    owner()
    vi.stubEnv('JOBHUNT_ACCESS_KEY', KEY)
    const res = await call(to)
    expect(res.status).toBe(400)
    expect(res.headers.get('location')).toBeNull()
    expect(JSON.stringify(await res.json())).not.toContain(KEY)
  })

  it('never logs the key or the built URL', async () => {
    owner()
    vi.stubEnv('JOBHUNT_ACCESS_KEY', KEY)
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    await call('/')
    await call('//evil')
    for (const s of spies) expect(JSON.stringify(s.mock.calls)).not.toContain(KEY)
  })
})

describe('jobhunt url helpers', () => {
  it('falls back to the default for an unset, malformed or non-http base', () => {
    expect(jobhuntBase(undefined)).toBe(DEFAULT_JOBHUNT_URL)
    expect(jobhuntBase('not a url')).toBe(DEFAULT_JOBHUNT_URL)
    expect(jobhuntBase('javascript:alert(1)')).toBe(DEFAULT_JOBHUNT_URL)
  })
  it('percent-encodes the key in the /k/ path', () => {
    expect(jobhuntTarget({ to: '/', key: 'a/b?c' })).toBe(`${DEFAULT_JOBHUNT_URL}/k/a%2Fb%3Fc`)
  })
})

describe('navigation links to the tracker', () => {
  it('the group is in the sidebar and every item goes through the owner hop (no key, no tracker URL in client data)', () => {
    expect(SIDEBAR.map((g) => g.id)).toEqual(['main', 'volume', 'more', 'jobhunt', 'admin'])
    for (const t of JOBHUNT.filter((x) => 'external' in x)) {
      expect(t.href.startsWith('/jobhunt/open?to=')).toBe(true)
      expect(JSON.stringify(t.href)).not.toContain('/k/')
      expect(t.href).not.toContain('vercel.app')
    }
  })
})
