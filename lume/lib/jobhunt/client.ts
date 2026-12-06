import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let cached: SupabaseClient | undefined
let cachedFor = ''

/** True when both env names for the tracker's database are set. */
export function jobhuntConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return !!(env.JOBHUNT_SUPABASE_URL?.trim() && env.JOBHUNT_SUPABASE_SERVICE_ROLE_KEY?.trim())
}

/**
 * Service-role client for the job hunt tracker's own Supabase project (a different
 * project from Lume's). Server-only: `server-only` makes any client import a build
 * error. Bypasses RLS, so call it only after `requireOwner`. Returns null when either
 * env name is missing; routes turn that into a 503.
 */
export function getJobhuntClient(): SupabaseClient | null {
  const url = process.env.JOBHUNT_SUPABASE_URL?.trim()
  const key = process.env.JOBHUNT_SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !key) return null
  if (cached && cachedFor === url + key.length) return cached
  cached = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  cachedFor = url + key.length
  return cached
}
