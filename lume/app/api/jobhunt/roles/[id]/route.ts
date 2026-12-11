import { z } from 'zod'
import { ROLE_STATUSES } from '@/lib/jobhunt/contract'
import { jobhuntBase } from '@/lib/jobhunt/url'
import { requireOwnerSession } from '@/lib/auth/guards'
import { json, trackerClient, serverError, waking } from '@/lib/jobhunt/route'
import { updateRoleStatus } from '@/lib/jobhunt/status'
import { parseJsonBody } from '@/lib/http/json'

const Body = z.object({ status: z.enum(ROLE_STATUSES) }).strict()

/**
 * PATCH /api/jobhunt/roles/[id] with { status }: the only write Lume makes to the tracker.
 * Owner's own session only (the agent's bearer is refused). Goes through the tracker's own
 * endpoint when JOBHUNT_ACCESS_KEY is set, else writes the status column directly.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOwnerSession(req)
  if (!guard.ok) return guard.response
  const auth = trackerClient()
  if (!auth.ok) return auth.response
  const raw = (await params).id
  if (!/^\d{1,12}$/.test(raw) || Number(raw) <= 0) return json({ error: 'invalid_id' }, 400)
  const body = await parseJsonBody(req, Body)
  if (!body.ok) return body.response
  const accessKey = process.env.JOBHUNT_ACCESS_KEY?.trim()
  try {
    const result = await updateRoleStatus(auth.db, Number(raw), body.data.status, {
      tracker: accessKey && accessKey.length >= 24 ? { baseUrl: jobhuntBase(process.env.JOBHUNT_URL), accessKey } : null,
    })
    if (!result.ok) {
      if (result.reason === 'waking') return waking()
      return result.reason === 'not_found' ? json({ error: 'not_found' }, 404) : serverError('status', new Error('update failed'))
    }
    return json({ id: result.id, status: result.status, statusChangedAt: result.statusChangedAt })
  } catch (e) {
    return serverError('status', e)
  }
}
