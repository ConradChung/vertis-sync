'use client'

import { ChevronRight, Menu, Search } from 'lucide-react'
import { ThemeToggle } from '@/components/theme/ThemeToggle'
import { OperatorChip } from '@/components/shell/OperatorChip'
import { Kbd } from '@/components/ui/kbd'
import { breadcrumbFor } from '@/components/shell/nav'
import { cn } from '@/lib/utils'

/** Section › page, with the page's icon; the page is the current location. Renders just "Lume" off the menu. */
export function Breadcrumb({ pathname }: { pathname: string }) {
  const crumb = breadcrumbFor(pathname)
  if (!crumb) return <span className="text-[14px] font-medium text-fg">Lume</span>
  const Icon = crumb.icon
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[14px]">
      {/* On phones only the page shows, except under Signals, where "Signals" must lead ("All" alone says nothing). */}
      <span data-crumb-section className={cn('truncate text-fg-46', crumb.section !== 'Signals' && 'max-sm:hidden')}>
        {crumb.section}
      </span>
      <ChevronRight aria-hidden className={cn('size-3.5 shrink-0 text-fg-46', crumb.section !== 'Signals' && 'max-sm:hidden')} strokeWidth={1.75} />
      <span data-crumb-page aria-current="page" className="flex min-w-0 items-center gap-2 font-medium text-fg">
        <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
        <span className="truncate">{crumb.page}</span>
      </span>
    </nav>
  )
}

/**
 * The bar above every page: the breadcrumb on the left, search (the command
 * palette) and the theme toggle on the right. On phones it also carries the
 * button that opens the navigation drawer.
 */
export function AppHeader({ pathname, operator, onMenu }: { pathname: string; operator?: string | null; onMenu: () => void }) {
  return (
    <header data-app-header className="app-header sticky top-0 z-20 flex h-(--topbar-h) items-center gap-3 border-b border-border bg-background px-4 pt-[env(safe-area-inset-top)] sm:px-6">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Open navigation"
        className="grid size-9 shrink-0 place-items-center rounded-lg text-fg-70 outline-none hover:bg-secondary hover:text-fg focus-visible:ring-2 focus-visible:ring-ring sm:hidden"
      >
        <Menu className="size-[18px]" strokeWidth={1.75} />
      </button>
      <Breadcrumb pathname={pathname} />
      <span className="flex-1" />
      {operator && <OperatorChip label={operator} className="max-sm:max-w-[7rem]" />}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event('lume:open-palette'))}
        aria-label="Search"
        title="Search (⌘K)"
        className="flex h-9 items-center gap-2 rounded-lg border border-border px-2.5 text-[14px] text-fg-46 outline-none transition-colors hover:bg-secondary hover:text-fg focus-visible:ring-2 focus-visible:ring-ring max-sm:size-9 max-sm:justify-center max-sm:border-0 max-sm:px-0 sm:w-56"
      >
        <Search className="size-4 shrink-0" strokeWidth={1.75} />
        <span className="flex-1 text-left max-sm:hidden">Search</span>
        <Kbd aria-hidden className="max-sm:hidden">⌘K</Kbd>
      </button>
      <ThemeToggle />
    </header>
  )
}
