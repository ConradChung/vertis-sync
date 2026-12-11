'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError } from '@/hooks/fetcher'
import { Spinner } from '@/components/ui/spinner'
import { WAKING_ERROR } from '@/lib/jobhunt/waking'

/** Ask again every 10 seconds, for up to 3 minutes, while the tracker's database wakes. */
export const WAKE_INTERVAL_MS = 10_000
export const WAKE_LIMIT_MS = 180_000

export const WAKING_TEXT = 'Waking the job hunt database. This takes about a minute.'

/** A fetchJson failure that means "the database is waking up" (503 jobhunt_waking), as opposed to not connected or a real failure. */
export const isWaking = (e: unknown): boolean => e instanceof ApiError && e.status === 503 && e.message === WAKING_ERROR

/** True for a PATCH/GET answer (status + parsed body) that says the database is waking. */
export const isWakingAnswer = (status: number, body: unknown): boolean => status === 503 && (body as { error?: string } | null)?.error === WAKING_ERROR

/**
 * SWR options that keep asking while the database wakes, with no reload and no loss of
 * filter or URL state. The first waking answer starts a 3 minute window; each failure inside
 * it schedules another try in 10 seconds; a success closes it; past it `exhausted` turns true
 * and the caller shows the ordinary error with a Retry button. Any other error is not retried.
 */
export function useWakingRetry() {
  const started = useRef<number | null>(null)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const [exhausted, setExhausted] = useState(false)
  useEffect(() => {
    const t = timers.current
    return () => {
      for (const id of t) clearTimeout(id)
    }
  }, [])
  const reset = useCallback(() => {
    started.current = null
    setExhausted(false)
  }, [])
  const options = useMemo(
    () => ({
      shouldRetryOnError: true,
      onErrorRetry: (err: unknown, _key: string, _cfg: unknown, revalidate: (o: { retryCount: number }) => void, opts: { retryCount: number }) => {
        if (!isWaking(err)) return
        started.current ??= Date.now()
        if (Date.now() - started.current >= WAKE_LIMIT_MS) {
          setExhausted(true)
          return
        }
        const id = setTimeout(() => {
          timers.current.delete(id)
          revalidate({ retryCount: opts.retryCount })
        }, WAKE_INTERVAL_MS)
        timers.current.add(id)
      },
      onSuccess: () => {
        started.current = null
        setExhausted(false)
      },
    }),
    []
  )
  return { options, exhausted, reset }
}

/** The calm inline state: a small progress mark and one line. */
export function WakingNote({ className }: { className?: string }) {
  return (
    <p role="status" data-waking className={className ?? 'flex items-center gap-2 text-[13px] text-fg-46'}>
      <Spinner className="size-3.5 shrink-0" />
      {WAKING_TEXT}
    </p>
  )
}

/** "<what> could not load." with a Retry button (never "refresh the page"). */
export function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <p data-failed className="flex items-center gap-3 text-[13px] text-fg-70">
      {what} could not load.
      <button type="button" onClick={onRetry} className="h-7 rounded-lg bg-secondary px-2.5 text-fg outline-none hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring">
        Retry
      </button>
    </p>
  )
}
