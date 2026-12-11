'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import useSWR from 'swr'
import useSWRInfinite from 'swr/infinite'
import { PlugZap } from 'lucide-react'
import { toast } from 'sonner'
import { Surface } from '@/components/shell/Surface'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { FilterBar } from '@/components/jobhunt/FilterBar'
import { ProgressStrip } from '@/components/jobhunt/ProgressStrip'
import { LoadFailed, WAKE_INTERVAL_MS, WAKE_LIMIT_MS, WakingNote, isWaking, isWakingAnswer, useWakingRetry } from '@/components/jobhunt/waking'
import { RoleItem, SkeletonRows, TableHead } from '@/components/jobhunt/RolesTable'
import { filtersToQuery, parseFilters, rolesApiUrl } from '@/components/jobhunt/filters'
import { ApiError, fetchJson } from '@/hooks/fetcher'
import type { RoleFilters, RoleRow, RoleStatus, RolesResponse, SummaryResponse } from '@/lib/jobhunt/contract'
import { sendJson } from '@/lib/validate/client'

/** 503 "not connected" (missing env). A waking database is also a 503, but it is not this. */
const isOffline = (e: unknown) => e instanceof ApiError && e.status === 503 && !isWaking(e)

/** The routes answered 503: the tracker's data is not wired up for this deployment. */
export function NotConnected() {
  return (
    <Empty data-state="not-connected" className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <PlugZap strokeWidth={1.75} />
        </EmptyMedia>
        <EmptyTitle>Job hunt data is not connected</EmptyTitle>
        <EmptyDescription>Lume cannot reach the job hunt tracker&apos;s data. The tracker itself still works from the sidebar link; the connection needs setting up on the server.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

/**
 * The job hunt pipeline inside Lume: the progress strip (Today's stat cards),
 * the filter chips (their state lives in the URL query, so a view can be
 * bookmarked and the sidebar can link to a tier) and the roles table, newest
 * posting first, loading more as you scroll.
 */
export function JobhuntScreen() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const qs = params?.toString() ?? ''
  const filters = useMemo(() => parseFilters(new URLSearchParams(qs)), [qs])

  function change(next: Partial<RoleFilters>) {
    const query = filtersToQuery({ ...filters, ...next })
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }

  // While the tracker's database wakes from hibernation both requests are asked again every 10 seconds (up to 3 minutes).
  const sumWake = useWakingRetry()
  const rolesWake = useWakingRetry()
  const summary = useSWR<SummaryResponse>('/api/jobhunt/summary', fetchJson, { revalidateOnFocus: true, ...sumWake.options })
  const roles = useSWRInfinite<RolesResponse>((_i, prev) => (prev && !prev.nextCursor ? null : rolesApiUrl(filters, prev?.nextCursor)), fetchJson, {
    revalidateFirstPage: true,
    revalidateOnFocus: false,
    ...rolesWake.options,
  })
  // A new view starts a fresh 3 minute window.
  const resetRolesWake = rolesWake.reset
  useEffect(() => resetRolesWake(), [qs, resetRolesWake])
  const pages = roles.data
  const first = pages?.[0]
  const rows = useMemo(() => (pages ?? []).flatMap((p) => p.rows), [pages])
  const hasMore = !!pages && !!pages[pages.length - 1]?.nextCursor

  // Optimistic status changes, by role id: shown at once, dropped on failure, and once the refetch lands.
  const [overrides, setOverrides] = useState<Record<string, RoleStatus>>({})
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  const hold = (id: string, on: boolean) =>
    setBusy((cur) => {
      const next = new Set(cur)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  const release = (id: string) =>
    setOverrides((o) => {
      const { [id]: _gone, ...rest } = o
      void _gone
      return rest
    })

  async function setStatus(row: RoleRow, next: RoleStatus) {
    setOverrides((o) => ({ ...o, [row.id]: next }))
    hold(row.id, true)
    const url = `/api/jobhunt/roles/${encodeURIComponent(row.id)}`
    const t0 = Date.now()
    let a = await sendJson(url, { status: next }, { method: 'PATCH' })
    // A waking database is not a failed save: keep the change on screen and ask again until the 3 minutes run out.
    while (isWakingAnswer(a.status, a.body) && Date.now() - t0 < WAKE_LIMIT_MS) {
      await new Promise((r) => setTimeout(r, WAKE_INTERVAL_MS))
      a = await sendJson(url, { status: next }, { method: 'PATCH' })
    }
    hold(row.id, false)
    if (a.status !== 200) {
      release(row.id)
      toast.error(isWakingAnswer(a.status, a.body) ? 'The job hunt database is still waking up, so the status was not saved. It is back to what it was.' : 'Could not save the status. It is back to what it was.')
      return
    }
    await Promise.all([roles.mutate(), summary.mutate()])
    release(row.id)
  }

  // Load the next page when the end of the list scrolls into view.
  const sentinel = useRef<HTMLDivElement>(null)
  const { setSize, isValidating } = roles
  const canObserve = typeof IntersectionObserver !== 'undefined'
  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasMore || isValidating || !canObserve) return
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) void setSize((n) => n + 1)
    })
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, isValidating, canObserve, setSize, rows.length])

  const offline = isOffline(roles.error) || isOffline(summary.error)
  const rolesWaking = !pages && isWaking(roles.error) && !rolesWake.exhausted
  const failed = !!roles.error && !pages && !offline && !rolesWaking
  const strip = summary.data ? 'ok' : summary.error && !isWaking(summary.error) ? 'failed' : isWaking(summary.error) ? (sumWake.exhausted ? 'failed' : 'waking') : 'loading'
  const retryAll = () => {
    sumWake.reset()
    rolesWake.reset()
    void summary.mutate()
    void roles.mutate()
  }

  return (
    <Surface className="gap-8 border-0 bg-transparent p-0">
      {offline ? (
        <NotConnected />
      ) : (
        <>
          <ProgressStrip summary={summary.data} state={strip} onRetry={retryAll} />
          <section aria-label="Roles" className="flex flex-col gap-4">
            <FilterBar filters={filters} counts={first?.counts} shown={first?.shown} total={first?.total} onChange={change} />
            {rolesWaking && <WakingNote />}
            {failed && <LoadFailed what="Roles" onRetry={retryAll} />}
            {!pages && !failed && !rolesWaking && <SkeletonRows />}
            {pages && rows.length === 0 && (
              <p data-empty className="text-[13px] text-fg-46">
                {first?.total === 0 ? 'No roles in the tracker yet.' : 'No roles match these filters.'}
              </p>
            )}
            {rows.length > 0 && (
              <div className="flex flex-col">
                <TableHead />
                <ul aria-label="Roles" className="flex flex-col divide-y divide-border">
                  {rows.map((r) => (
                    <RoleItem key={r.id} row={r} status={overrides[r.id] ?? r.status} filterStatus={filters.status} busy={busy.has(r.id)} onStatus={setStatus} />
                  ))}
                </ul>
                {hasMore && <div ref={sentinel} data-sentinel className="h-8" aria-hidden />}
                {hasMore && !canObserve && (
                  <button type="button" onClick={() => void setSize((n) => n + 1)} className="h-8 self-start text-[13px] text-fg-70 hover:text-fg">
                    Load more
                  </button>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </Surface>
  )
}
