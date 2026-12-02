'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Ellipsis } from 'lucide-react'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { APPROVALS_HREF, TABS, isActiveTab } from '@/components/shell/tabs'
import { NavBadge } from '@/components/shell/NavBadge'
import { ADMIN, MORE, VOLUME, type NavTab } from '@/components/shell/nav'
import { cn } from '@/lib/utils'

/** The agent chat itself (not its project pages): full-screen on phones. */
export const isChatRoute = (pathname: string) => pathname === '/agent'

/**
 * Phone navigation (below `sm`): a flat bottom tab bar with the five primary
 * tabs plus More, which opens a sheet with the Volume, More and Admin groups.
 * The header (with the drawer button, search and theme) is the shared
 * AppHeader. Both respect the safe-area insets.
 */
/**
 * Tracks the visual viewport so phone layouts can size to the space above the
 * on-screen keyboard: sets `--vvh` (px) on <html>, and `data-kb` while the
 * keyboard is open (the bottom tab bar hides then).
 */
function useVisualViewport() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    const update = () => {
      root.style.setProperty('--vvh', `${Math.round(vv.height)}px`)
      // iOS scrolls the layout under the keyboard instead of resizing it: pin fixed layouts to the visible top.
      root.style.setProperty('--vvtop', `${Math.round(vv.offsetTop)}px`)
      const kb = window.innerHeight - vv.height > 150 && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 639.98px)').matches
      if (kb) root.dataset.kb = '1'
      else delete root.dataset.kb
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      root.style.removeProperty('--vvh')
      root.style.removeProperty('--vvtop')
      delete root.dataset.kb
    }
  }, [])
}

export function MobileNav({
  pathname,
  warm,
  pending = 0,
}: {
  pathname: string
  warm: (href: string) => void
  /** Awaiting pending actions: a badge on the Replies tab in the bottom bar. */
  pending?: number
}) {
  useVisualViewport()
  // The agent chat (/agent) takes the whole phone screen: its own slim header
  // and drawer replace this header and the bottom bar (globals.css html[data-chat]).
  const chat = isChatRoute(pathname)
  useEffect(() => {
    const root = document.documentElement
    if (chat) root.dataset.chat = '1'
    else delete root.dataset.chat
    return () => {
      delete root.dataset.chat
    }
  }, [chat])
  const [more, setMore] = useState(false)
  useEffect(() => setMore(false), [pathname])
  const primary = TABS.filter((t) => t.primary)
  const rest = TABS.filter((t) => !t.primary)
  const restActive = rest.some((t) => isActiveTab(pathname, t.href))

  return (
    <>
      {!chat && (
      <>
      <nav aria-label="Primary" className="mobile-bottom fixed inset-x-0 bottom-0 z-30 flex h-[var(--bottombar-h)] items-stretch gap-1 border-t border-border bg-background px-2 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] sm:hidden">
        {primary.map((t) => {
          const active = isActiveTab(pathname, t.href)
          const Icon = t.icon
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? 'page' : undefined}
              onPointerDown={() => warm(t.href)}
              className={cn(
                'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-fg-46 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                active && 'bg-surface-2 text-fg'
              )}
            >
              <Icon className="size-5" strokeWidth={1.75} aria-hidden />
              {t.label}
              {t.href === APPROVALS_HREF && <NavBadge count={pending} className="absolute top-0.5 right-[calc(50%-24px)]" />}
            </Link>
          )
        })}
        <button
          type="button"
          onClick={() => setMore(true)}
          aria-haspopup="dialog"
          aria-expanded={more}
          className={cn(
            'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-fg-46 outline-none focus-visible:ring-2 focus-visible:ring-ring',
            restActive && 'bg-surface-2 text-fg'
          )}
        >
          <Ellipsis className="size-5" strokeWidth={1.75} aria-hidden />
          {restActive ? TABS.find((t) => isActiveTab(pathname, t.href))?.label : 'More'}
        </button>
      </nav>
      </>
      )}

      <Sheet open={more} onOpenChange={setMore}>
        <SheetContent side="bottom" className="rounded-t-2xl px-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
          <SheetTitle className="sr-only">Navigate</SheetTitle>
          <NavGroup title="Volume" tabs={VOLUME} pathname={pathname} warm={warm} />
          <NavGroup title="More" tabs={MORE} pathname={pathname} warm={warm} />
          <NavGroup title="Admin" tabs={ADMIN} pathname={pathname} warm={warm} />
        </SheetContent>
      </Sheet>
    </>
  )
}

/** One labelled group of the More sheet; flow tabs show their step number. */
function NavGroup({ title, tabs, pathname, warm }: { title: string; tabs: NavTab[]; pathname: string; warm: (href: string) => void }) {
  if (!tabs.length) return null
  return (
    <section className="mb-3 last:mb-0">
      <p className="px-1 pb-2 text-[13px] font-medium text-fg-46">{title}</p>
      <ul className="grid grid-cols-2 gap-2">
        {tabs.map((t) => {
          const active = isActiveTab(pathname, t.href)
          const Icon = t.icon
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                onPointerDown={() => warm(t.href)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-14 items-center gap-3 rounded-lg border border-border px-4 text-[15px] text-fg outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active && 'bg-surface-2'
                )}
              >
                {t.step ? <span aria-hidden className="text-[13px] text-fg-46">{t.step}</span> : null}
                <Icon className="size-5" strokeWidth={1.75} aria-hidden />
                {t.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
