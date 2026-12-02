import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/auth/guards'
import { dbErrorResponse } from '@/lib/http/errors'
import { loadLive } from '@/lib/live/store'

/**
 * `GET /api/live`: the whole /live picture (six loops, their items and the
 * path each took, pulses, bridges, the feed) built in one pass. Owner only
 * (a signed-out request is 401, a portal user 403). Read only, polled.
 */
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const auth = await requireOwner(req)
  if (!auth.ok) return auth.response
  try {
    const body = await loadLive()
    return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return dbErrorResponse(err, 'api/live')
  }
}
