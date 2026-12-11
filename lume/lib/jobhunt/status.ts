import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ROLE_STATUSES, type RoleStatus } from './contract'
import { invalidateDataset } from './load'
import { dbStatus } from './status-map'
import { isWakingBody, isWakingStatus } from './waking'

export const isRoleStatus = (v: unknown): v is RoleStatus => typeof v === 'string' && (ROLE_STATUSES as readonly string[]).includes(v)

export type StatusResult =
  | { ok: true; id: string; status: RoleStatus; statusChangedAt: string | null; via: 'tracker' | 'database' }
  | { ok: false; reason: 'not_found' | 'failed' | 'waking' }

interface TrackerEndpoint {
  baseUrl: string
  accessKey: string
}

/**
 * Change one role's status the way the tracker does (PATCH /api/jobs/[id]). The tracker's
 * own endpoint is preferred when its private access key is configured: it also refreshes
 * the recruiter after-accept follow-ups. Otherwise (no key, or the call fails for any
 * reason but "not found") the same column is written directly; the tracker's database
 * trigger stamps status_changed_at and updated_at, so only the follow-up refresh is lost.
 */
export async function updateRoleStatus(
  db: SupabaseClient,
  id: number,
  status: RoleStatus,
  opts: { tracker?: TrackerEndpoint | null; fetchImpl?: typeof fetch } = {}
): Promise<StatusResult> {
  const value = dbStatus(status)
  const doFetch = opts.fetchImpl ?? fetch
  if (opts.tracker) {
    try {
      const res = await doFetch(`${opts.tracker.baseUrl}/api/jobs/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: `jh_access=${opts.tracker.accessKey}` },
        body: JSON.stringify({ status: value }),
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      })
      if (res.status === 404) return { ok: false, reason: 'not_found' }
      if (res.ok) {
        const body = (await res.json().catch(() => null)) as { status?: string; status_changed_at?: string | null } | null
        if (body?.status === value) {
          invalidateDataset()
          return { ok: true, id: String(id), status, statusChangedAt: body.status_changed_at ?? null, via: 'tracker' }
        }
      }
    } catch {
      // fall through to the direct write
    }
  }
  const { data, error, status: httpStatus } = await db.from('jobs').update({ status: value }).eq('id', id).select('id, status, status_changed_at').maybeSingle()
  if (error) return { ok: false, reason: isWakingStatus(httpStatus) || isWakingBody(error.message) ? 'waking' : 'failed' }
  if (!data) return { ok: false, reason: 'not_found' }
  invalidateDataset()
  return { ok: true, id: String(data.id), status, statusChangedAt: data.status_changed_at ?? null, via: 'database' }
}
