'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { Ellipsis } from 'lucide-react'
import { APPROVALS_HREF, TABS, isActiveTab } from '@/components/shell/tabs'
import { NavBadge } from '@/components/shell/NavBadge'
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
  onMore,
}: {
  pathname: string
  warm: (href: string) => void
  /** Awaiting pending actions: a badge on the Replies tab in the bottom bar. */
  pending?: number
  /** Opens the navigation drawer (the same one the header button opens): Volume, More and Admin. */
  onMore?: () => void
}) {
  useVisualViewport()
  // The agent chat (/agent) sets <html data-chat> (page scroll off, the chat scrolls itself),
  // but keeps the same header and bottom bar as every other page.
  const chat = isChatRoute(pathname)
  useEffect(() => {
    const root = document.documentElement
    if (chat) root.dataset.chat = '1'
    else delete root.dataset.chat
    return () => {
      delete root.dataset.chat
    }
  }, [chat])
  const primary = TABS.filter((t) => t.primary)
  const rest = TABS.filter((t) => !t.primary)
  const restActive = rest.some((t) => isActiveTab(pathname, t.href))

  return (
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
        onClick={onMore}
        aria-haspopup="dialog"
        className={cn(
          'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-fg-46 outline-none focus-visible:ring-2 focus-visible:ring-ring',
          restActive && 'bg-surface-2 text-fg'
        )}
      >
        <Ellipsis className="size-5" strokeWidth={1.75} aria-hidden />
        More
      </button>
    </nav>
  )
}
