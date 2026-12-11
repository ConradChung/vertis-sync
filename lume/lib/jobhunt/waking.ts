/**
 * The tracker's Supabase project is on the free tier and hibernates when idle. While it
 * wakes, its REST API answers a Cloudflare error page (HTTP 526 "Invalid SSL certificate",
 * served from a host named like ...hibernation-pool-us-west-1.supabase.com) for roughly a
 * minute or two, then works normally. The requests themselves are what wake it, so the right
 * answer is "try again shortly", not a failure. No `server-only` import: the page reuses the
 * constants.
 */

/** The error code in the 503 body the page waits on. Distinct from "jobhunt_not_configured" (missing env) and a real failure (502 "jobhunt_unavailable"). */
export const WAKING_ERROR = 'jobhunt_waking'
export const WAKING_RETRY_SECONDS = 10

/** An error from a tracker query, keeping the HTTP status PostgREST answered with (the thrown message alone would lose it). */
export class TrackerDbError extends Error {
  readonly status: number | null
  constructor(message: string, status: number | null) {
    super(message)
    this.name = 'TrackerDbError'
    this.status = status
  }
}

/** Build the error for a failed supabase-js result: `{ error, status }`. The message is kept short; it can be a whole HTML page. */
export function trackerError(label: string, result: { error: { message?: string } | null; status?: number | null }): TrackerDbError {
  return new TrackerDbError(`jobhunt ${label}: ${String(result.error?.message ?? 'failed').slice(0, 300)}`, typeof result.status === 'number' ? result.status : null)
}

/** Cloudflare's own 52x range (520-526 and friends): the origin behind the host is not answering properly. */
export const isWakingStatus = (status: number | null | undefined): boolean => typeof status === 'number' && status >= 520 && status <= 530

/**
 * True when a body that should have been JSON is the hibernation host's page: it names the
 * hibernation host, or it is HTML (a Cloudflare error page) where PostgREST speaks JSON.
 */
export function isWakingBody(body: unknown): boolean {
  if (typeof body !== 'string') return false
  const head = body.slice(0, 2000)
  return /hibernation-pool/i.test(head) || /^\s*<!doctype html/i.test(head) || /^\s*<html[\s>]/i.test(head) || /Unexpected token '?<'?/i.test(head)
}

/** Whether a thrown error means "the tracker's database is waking up". */
export function isWakingError(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  const status = (err as { status?: unknown }).status
  if (isWakingStatus(typeof status === 'number' ? status : null)) return true
  return isWakingBody(err.message.replace(/^jobhunt [\w ]+: /, ''))
}
