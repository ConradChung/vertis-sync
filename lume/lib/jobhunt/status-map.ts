import type { RoleStatus } from './contract'
import { ROLE_STATUSES } from './contract'

/** The tracker stores "Not a fit" as `not_fit`; the contract calls it `not_a_fit`. */
export const dbStatus = (s: RoleStatus | 'any'): string => (s === 'not_a_fit' ? 'not_fit' : s)

/** A tracker status as the contract's. Unknown values read as `new`, the tracker's own fallback. */
export function contractStatus(db: string | null | undefined): RoleStatus {
  if (db === 'not_fit') return 'not_a_fit'
  return (ROLE_STATUSES as readonly string[]).includes(db ?? '') ? (db as RoleStatus) : 'new'
}
