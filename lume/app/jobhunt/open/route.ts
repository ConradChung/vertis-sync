import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/auth/guards'
import { jobhuntTarget } from '@/lib/jobhunt/url'

/**
 * Owner-only hop from Lume to the job hunt tracker (a separate app with its
 * own sign-in). Checks the Lume owner session, then redirects: to the
 * tracker's private /k/<JOBHUNT_ACCESS_KEY> link when that env var is set, else
 * to the plain tracker URL. The key and the built URL are never logged or
 * returned in a body; the key exists only in the Location header.
 */
export async function GET(req: Request) {
  const auth = await requireOwner()
  if (!auth.ok) return auth.response
  if (auth.via !== 'session') return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const to = new URL(req.url).searchParams.get('to')
  const target = jobhuntTarget({ to, base: process.env.JOBHUNT_URL, key: process.env.JOBHUNT_ACCESS_KEY })
  if (!target) return NextResponse.json({ error: 'bad_destination' }, { status: 400 })

  const res = NextResponse.redirect(target, 307)
  res.headers.set('Cache-Control', 'no-store')
  res.headers.set('Referrer-Policy', 'no-referrer')
  return res
}
