'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useSWRConfig } from 'swr'
import { CommandPalette } from '@/components/shell/CommandPalette'
import { MobileNav } from '@/components/shell/MobileNav'
import { prefetchTab, TAB_KEYS } from '@/lib/prefetch/tabs'
import { tabForChord } from '@/components/shell/nav'
import { AppHeader } from '@/components/shell/AppHeader'
import { Brand, Sidebar, SidebarNav } from '@/components/shell/Sidebar'
import { useSidebarCollapsed } from '@/components/shell/sidebarState'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { usePendingCount } from '@/hooks/usePendingCount'

export { TABS, isActiveTab } from '@/components/shell/tabs'

/**
 * The app frame: a fixed left sidebar (sm and up; 232px, collapsible to an
 * icon rail that the browser remembers), the page column with its header bar,
 * and on phones the bottom tab bar plus a slide-in drawer opened from the
 * header. Alt + a step's number or a tab's letter jumps there from anywhere;
 * ⌘K opens the command palette.
 *
 * `operator`: the Grok Bot's vertical name (or "Master") when an operator key
 * holds the session, from the server layout; shown as a small chip.
 */
export function TopBar({ operator = null, children }: { operator?: string | null; children?: ReactNode } = {}) {
  const pathname = usePathname()
  const router = useRouter()
  // Awaiting pending actions (polled every 30 s): the Replies badge, desktop and phone.
  const pending = usePendingCount()
  const { cache, mutate } = useSWRConfig()
  const warm = useCallback(
    (href: string) => prefetchTab(href, { mutate, hasData: (key) => cache.get(key)?.data !== undefined }),
    [cache, mutate]
  )
  const [collapsed, setCollapsed] = useSidebarCollapsed()
  const [drawer, setDrawer] = useState(false)
  useEffect(() => setDrawer(false), [pathname])

  // Once the first screen has settled, quietly warm the other tabs so the
  // first click on each renders from cache (and refreshes in the background).
  useEffect(() => {
    const run = () => {
      for (const href of Object.keys(TAB_KEYS)) if (!pathname.startsWith(href)) warm(href)
    }
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(run, { timeout: 4_000 })
      return () => w.cancelIdleCallback?.(id)
    }
    const t = setTimeout(run, 1_500)
    return () => clearTimeout(t)
    // First mount only: later navigations are covered by hover/focus warming.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Alt + step number or tab letter jumps from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
      const t = tabForChord(e.code)
      if (!t) return
      // Letters stay typeable (⌥-characters) inside text fields; numbers always jump.
      const el = e.target as HTMLElement | null
      const editing = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
      if (editing && !t.step) return
      e.preventDefault()
      router.push(t.href)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [router])

  return (
    <>
      <Sidebar pathname={pathname} warm={warm} pending={pending} collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
      <MobileNav pathname={pathname} warm={warm} pending={pending} onMore={() => setDrawer(true)} />
      <Sheet open={drawer} onOpenChange={setDrawer}>
        <SheetContent side="left" showCloseButton={false} className="w-[280px] max-w-[85vw] gap-0 rounded-none bg-sidebar p-0 sm:hidden">
          <SheetTitle className="sr-only">Navigate</SheetTitle>
          <div className="flex h-11 shrink-0 items-center px-3 pt-[env(safe-area-inset-top)]">
            <Brand />
          </div>
          <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 pt-2 pb-6" data-drawer>
            <SidebarNav pathname={pathname} warm={warm} pending={pending} onNavigate={() => setDrawer(false)} />
          </div>
        </SheetContent>
      </Sheet>
      <div className="app-main">
        <div className="app-panel">
          <AppHeader pathname={pathname} operator={operator} onMenu={() => setDrawer(true)} />
          {children}
        </div>
      </div>
      <CommandPalette />
    </>
  )
}
