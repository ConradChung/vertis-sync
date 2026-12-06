import 'server-only'
import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getJobhuntClient } from './client'

/** Owner-only responses carry the owner's data: never cached by a shared cache. */
export const PRIVATE = { 'cache-control': 'private, no-store' }

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: PRIVATE })

export const notConfigured = () =>
  json({ error: 'jobhunt_not_configured', message: 'Set JOBHUNT_SUPABASE_URL and JOBHUNT_SUPABASE_SERVICE_ROLE_KEY to read the job hunt tracker.' }, 503)

/** The tracker client, or a ready 503 when the env names are missing. Call after the owner guard. */
export function trackerClient(): { ok: true; db: SupabaseClient } | { ok: false; response: NextResponse } {
  const db = getJobhuntClient()
  return db ? { ok: true, db } : { ok: false, response: notConfigured() }
}

/** Failure detail stays in the server log: a tracker error can quote a row. */
export function serverError(label: string, err: unknown) {
  console.error(`jobhunt ${label} failed`, err instanceof Error ? err.message.slice(0, 200) : 'unknown')
  return json({ error: 'jobhunt_unavailable' }, 502)
}
