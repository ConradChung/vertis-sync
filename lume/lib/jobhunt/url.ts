import { safeNext } from '@/lib/auth/safeNext'

/** The job hunt tracker's address when JOBHUNT_URL is not set. */
export const DEFAULT_JOBHUNT_URL = 'https://job-search-two-sandy.vercel.app'

/** The tracker's base URL (no trailing slash): JOBHUNT_URL if it is a valid http(s) URL, else the default. */
export function jobhuntBase(env: string | undefined): string {
  const raw = env?.trim()
  if (raw) {
    try {
      const u = new URL(raw)
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.origin
    } catch {
      /* fall through to the default */
    }
  }
  return DEFAULT_JOBHUNT_URL
}

/**
 * Where /jobhunt/open sends the owner, or null when `to` is not a safe
 * same-site path. The tracker's private link (/k/<key>) takes no destination,
 * so with a key the owner lands on its default page; without one the plain
 * tracker URL is used (path included) and the tracker asks him to sign in.
 */
export function jobhuntTarget(opts: { to: string | null; base?: string; key?: string }): string | null {
  const to = opts.to === null || opts.to === '' ? '/' : safeNext(opts.to)
  if (to === null) return null
  const base = jobhuntBase(opts.base)
  const key = opts.key?.trim()
  return key ? `${base}/k/${encodeURIComponent(key)}` : `${base}${to}`
}
