import { DEFAULT_ROLE_FILTERS, type RoleFilters, type RolesResponse } from '@/lib/jobhunt/contract'
import { applyFilters, chipCounts } from '@/lib/jobhunt/filters'
import { loadDataset } from '@/lib/jobhunt/load'
import { companyRow } from '@/lib/jobhunt/rows'
import { requireOwner } from '@/lib/auth/guards'
import { attempt, json, trackerClient, serverError } from '@/lib/jobhunt/route'
import { parseRoleQuery } from '@/lib/jobhunt/query'

/**
 * GET /api/jobhunt/roles?tier=&fit=&people=&section=&status=&size=&q=&cursor=&limit=
 * The tracker's table: one row per company (its best role), filtered and paged, with
 * every filter chip's count. Owner only; 503 when the tracker's database is not configured.
 */
export async function GET(req: Request) {
  const guard = await requireOwner(req)
  if (!guard.ok) return guard.response
  const auth = trackerClient()
  if (!auth.ok) return auth.response
  const parsed = parseRoleQuery(new URL(req.url).searchParams, DEFAULT_ROLE_FILTERS)
  if (!parsed.ok) return json({ error: 'invalid_query', field: parsed.field }, 400)
  const { filters, offset, limit } = parsed
  try {
    const { companies } = await attempt(() => loadDataset(auth.db))
    const matched = applyFilters(companies, filters as RoleFilters)
    const page = matched.slice(offset, offset + limit)
    const body: RolesResponse = {
      rows: page.map(companyRow),
      counts: chipCounts(companies, filters),
      shown: matched.length,
      total: companies.length,
      nextCursor: offset + limit < matched.length ? String(offset + limit) : null,
    }
    return json(body)
  } catch (e) {
    return serverError('roles', e)
  }
}
