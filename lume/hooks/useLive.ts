'use client'

import useSWR from 'swr'
import { fetchJson } from '@/hooks/fetcher'
import type { LivePayload } from '@/lib/live/types'

export const LIVE_KEY = '/api/live'
/** The page polls every 20 s (the data moves a few items a day). */
export const LIVE_POLL_MS = 20_000

export function useLive() {
  return useSWR<LivePayload>(LIVE_KEY, fetchJson, { refreshInterval: LIVE_POLL_MS, revalidateOnFocus: true, keepPreviousData: true })
}
