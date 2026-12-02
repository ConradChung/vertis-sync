'use client'

import { useCallback, useEffect, useState } from 'react'

/** localStorage key for the sidebar's collapsed state (per browser). "1" = icon rail. */
export const SIDEBAR_KEY = 'lume:sidebar-collapsed'

/** Reads the remembered state; unavailable or blocked storage means expanded. */
export function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) === '1'
  } catch {
    return false
  }
}

/** Writes the state to storage and to <html data-sidebar>, which the layout CSS reads. */
export function writeCollapsed(collapsed: boolean) {
  try {
    window.localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0')
  } catch {
    /* private window: the state lasts for this page only */
  }
  const root = document.documentElement
  if (collapsed) root.dataset.sidebar = 'collapsed'
  else delete root.dataset.sidebar
}

/**
 * The collapsed state. The first render is expanded (matches the server); the
 * remembered value is applied right after, while <html data-sidebar> (set by
 * an inline script before paint) already has the layout in the right shape.
 */
export function useSidebarCollapsed(): [boolean, (next: boolean) => void] {
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => {
    const c = readCollapsed()
    setCollapsed(c)
    writeCollapsed(c)
  }, [])
  const set = useCallback((next: boolean) => {
    setCollapsed(next)
    writeCollapsed(next)
  }, [])
  return [collapsed, set]
}
