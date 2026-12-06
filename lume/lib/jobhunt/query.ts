import type { RoleFilters } from './contract'
import { ROLE_STATUSES } from './contract'

const ENUMS = {
  tier: ['tier1', 'tier2', 'tier3', 'blocked', 'all'],
  fit: ['passes', 'flagged', 'all'],
  people: ['all', 'none', 'has'],
  section: ['all', 'main', 'referrals'],
  status: ['any', ...ROLE_STATUSES],
  size: ['all', 'small', 'medium', 'large'],
} as const

export const DEFAULT_LIMIT = 100
export const MAX_LIMIT = 200
const MAX_Q = 100

export type RoleQuery = { ok: true; filters: RoleFilters; offset: number; limit: number } | { ok: false; field: string }

/** Filters, cursor and limit from a query string; a missing filter takes its default, an unknown value is rejected. */
export function parseRoleQuery(params: URLSearchParams, defaults: RoleFilters): RoleQuery {
  const filters: RoleFilters = { ...defaults }
  for (const g of Object.keys(ENUMS) as (keyof typeof ENUMS)[]) {
    const v = params.get(g)
    if (v === null || v === '') continue
    if (!(ENUMS[g] as readonly string[]).includes(v)) return { ok: false, field: g }
    ;(filters as unknown as Record<string, string>)[g] = v
  }
  const q = params.get('q')
  if (q !== null) {
    if (q.length > MAX_Q) return { ok: false, field: 'q' }
    filters.q = q.trim()
  }
  let offset = 0
  const cursor = params.get('cursor')
  if (cursor) {
    if (!/^\d{1,7}$/.test(cursor)) return { ok: false, field: 'cursor' }
    offset = Number(cursor)
  }
  let limit = DEFAULT_LIMIT
  const rawLimit = params.get('limit')
  if (rawLimit) {
    if (!/^\d{1,4}$/.test(rawLimit) || Number(rawLimit) < 1) return { ok: false, field: 'limit' }
    limit = Math.min(Number(rawLimit), MAX_LIMIT)
  }
  return { ok: true, filters, offset, limit }
}
