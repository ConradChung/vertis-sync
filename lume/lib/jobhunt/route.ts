import 'server-only'
import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getJobhuntClient } from './client'
import { WAKING_ERROR, WAKING_RETRY_SECONDS, isWakingError } from './waking'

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

/** The tracker's database is waking from hibernation: 503 with a Retry-After, so the page waits and asks again. */
export const waking = () =>
  NextResponse.json({ error: WAKING_ERROR, retryAfterSeconds: WAKING_RETRY_SECONDS }, { status: 503, headers: { ...PRIVATE, 'retry-after': String(WAKING_RETRY_SECONDS) } })

/**
 * One quick second attempt when the first one finds the database waking (it often answers on the
 * second knock), then the caller's catch turns a second waking error into the 503. Nothing longer
 * runs here: the page does the waiting.
 */
export async function attempt<T>(fn: () => Promise<T>, pauseMs = 400): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    if (!isWakingError(e)) throw e
    await new Promise((r) => setTimeout(r, pauseMs))
    return await fn()
  }
}

/** Failure detail stays in the server log: a tracker error can quote a row. A waking database is 503 "jobhunt_waking", a real failure 502. */
export function serverError(label: string, err: unknown) {
  if (isWakingError(err)) return waking()
  console.error(`jobhunt ${label} failed`, err instanceof Error ? err.message.slice(0, 200) : 'unknown')
  return json({ error: 'jobhunt_unavailable' }, 502)
}
