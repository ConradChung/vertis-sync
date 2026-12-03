import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  generateLink: vi.fn(),
  verifyOtp: vi.fn(),
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: () => ({ auth: { admin: { generateLink: h.generateLink } } }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { verifyOtp: h.verifyOtp } }) }))

import { GET } from '@/app/auth/key/route'
import { safeNext } from '@/lib/auth/safeNext'

const req = (k?: string, next?: string) => {
  const q = new URLSearchParams()
  if (k !== undefined) q.set('k', k)
  if (next !== undefined) q.set('next', next)
  return new Request(`https://lume.test/auth/key${q.size ? `?${q}` : ''}`)
}
const KEY = 'k'.repeat(43)

describe('/auth/key', () => {
  beforeEach(() => {
    vi.stubEnv('LUME_OWNER_KEY', 'k'.repeat(43))
    vi.stubEnv('LUME_ALLOWED_EMAIL', 'owner@example.com')
    h.generateLink.mockResolvedValue({ data: { properties: { hashed_token: 'th' } }, error: null })
    h.verifyOtp.mockResolvedValue({ error: null })
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.clearAllMocks()
  })

  it('404s when no key is configured', async () => {
    vi.stubEnv('LUME_OWNER_KEY', '')
    expect((await GET(req('x'))).status).toBe(404)
    expect(h.generateLink).not.toHaveBeenCalled()
  })

  it('rejects a wrong or missing key without minting a token', async () => {
    for (const k of [undefined, 'wrong']) {
      const res = await GET(req(k))
      expect(res.headers.get('location')).toContain('/login?error=')
    }
    expect(h.generateLink).not.toHaveBeenCalled()
  })

  it('signs the owner in with the right key', async () => {
    const res = await GET(req('k'.repeat(43)))
    expect(h.generateLink).toHaveBeenCalledWith({ type: 'magiclink', email: 'owner@example.com' })
    expect(h.verifyOtp).toHaveBeenCalledWith({ token_hash: 'th', type: 'magiclink' })
    expect(res.headers.get('location')).toMatch(/\/overview$/)
  })

  it("clears a Grok Bot's lume_op cookie: the owner signing in is not attributed to a bot", async () => {
    const res = await GET(req('k'.repeat(43)))
    expect(res.headers.get('set-cookie') ?? '').toMatch(/lume_op=;.*(Max-Age=0|Expires=Thu, 01 Jan 1970)/i)
  })

  describe('next', () => {
    const where = async (next?: string) => (await GET(req(KEY, next))).headers.get('location')

    it('lands on a valid same-origin path after a correct key', async () => {
      expect(await where('/live')).toBe('https://lume.test/live')
      expect(await where('/signals/hiring')).toBe('https://lume.test/signals/hiring')
      expect(await where('/live?range=7d')).toBe('https://lume.test/live?range=7d')
      expect(h.generateLink).toHaveBeenCalledTimes(3)
    })

    it('falls back to /overview for anything else', async () => {
      const bad = [
        '//evil.com',
        '/\\evil.com',
        'https://evil.com',
        '/@evil.com',
        '/a\\b',
        '/a@b',
        '/javascript:alert(1)',
        'live',
        '/live\nSet-Cookie: x=1',
        '/live\u0000',
        '/' + 'a'.repeat(200),
        '',
      ]
      for (const next of bad) expect(await where(next), JSON.stringify(next)).toBe('https://lume.test/overview')
      expect(await where(undefined)).toBe('https://lume.test/overview')
    })

    it('accepts exactly 200 characters and rejects 201', async () => {
      expect(await where('/' + 'a'.repeat(199))).toBe('https://lume.test/' + 'a'.repeat(199))
      expect(await where('/' + 'a'.repeat(200))).toBe('https://lume.test/overview')
    })

    it('a wrong key still fails to /login whatever next says', async () => {
      for (const next of ['/live', '//evil.com', undefined]) {
        const res = await GET(req('wrong', next))
        expect(res.headers.get('location')).toBe('https://lume.test/login?error=exchange_failed')
      }
      expect(h.generateLink).not.toHaveBeenCalled()
    })

    it('a failed session mint still fails to /login, not to next', async () => {
      h.verifyOtp.mockResolvedValue({ error: { message: 'x' } })
      expect(await where('/live')).toBe('https://lume.test/login?error=exchange_failed')
    })

    it('safeNext keeps a colon in the query but not in the path', () => {
      expect(safeNext('/live?from=a:b')).toBe('/live?from=a:b')
      expect(safeNext('/a:b')).toBeNull()
      expect(safeNext(null)).toBeNull()
    })
  })
})
