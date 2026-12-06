'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowUpRight, ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { IconSwap } from '@/components/shell/IconSwap'
import { NavBadge } from '@/components/shell/NavBadge'
import { LumeMark } from '@/components/shell/LumeMark'
import { JOBHUNT_PAGE, JOBHUNT_TIERS, SIDEBAR, SIGNAL_SUBS, type NavTab } from '@/components/shell/nav'
import { APPROVALS_HREF, isActiveTab } from '@/components/shell/tabs'
import { tabOf } from '@/components/signals/SignalsNav'
import { cn } from '@/lib/utils'

const ROW =
  'sb-item group/row relative flex h-7 items-center gap-2.5 rounded-lg px-2 text-[13px] font-medium text-fg-70 outline-none transition-colors hover:bg-secondary hover:text-fg focus-visible:ring-2 focus-visible:ring-ring'
const ROW_ACTIVE = 'bg-surface-2 text-fg hover:bg-surface-2 light:bg-surface-3 light:hover:bg-surface-3'

/**
 * The navigation itself: grouped links with Signals' tabs as indented
 * sub-items on a thin tree line, a collapsible Volume group with its 1-5 step
 * numbers as quiet badges, then More and Admin. Used by the fixed desktop
 * sidebar and by the phone drawer. Icons share one stroke weight; the
 * active item is a slightly lighter pill, never an accent fill.
 */
export function SidebarNav({ pathname, warm, pending, onNavigate }: { pathname: string; warm: (href: string) => void; pending: number; onNavigate?: () => void }) {
  const inVolume = SIDEBAR.find((g) => g.id === 'volume')!.tabs.some((t) => isActiveTab(pathname, t.href))
  const [volume, setVolume] = useState(inVolume)
  useEffect(() => {
    if (inVolume) setVolume(true)
  }, [inVolume])
  const signalSub = pathname.startsWith('/signals') ? tabOf(pathname) : null
  // Which tier shortcut is current on the job hunt page: the default view is Tier 1.
  const searchParams = useSearchParams()
  const onJobhunt = isActiveTab(pathname, JOBHUNT_PAGE.href)
  const tierParam = searchParams?.get('tier') ?? null
  const tierNow = onJobhunt && JOBHUNT_TIERS.some((t) => t.tier === tierParam) ? tierParam : null

  const link = (t: NavTab, opts: { current?: boolean; railActive?: boolean } = {}) => {
    const active = opts.current ?? isActiveTab(pathname, t.href)
    const Icon = t.icon
    if ('external' in t) {
      // Leaves Lume: a plain anchor into a new tab (the route checks the owner session), no prefetch, no active state.
      return (
        <a key={t.href} href={t.href} target="_blank" rel="noopener noreferrer" title={`${t.label} (opens in a new tab)`} onClick={onNavigate} className={ROW}>
          <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
          <span className="sb-label flex-1 truncate">{t.label}</span>
          <ArrowUpRight data-external aria-hidden className="sb-label size-3.5 shrink-0 text-fg-24" strokeWidth={1.75} />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      )
    }
    return (
      <Link
        key={t.href}
        href={t.href}
        title={t.key ? `${t.label} (⌥${t.key})` : t.label}
        aria-label={t.href === APPROVALS_HREF && pending > 0 ? `${t.label}, ${pending} waiting for approval` : undefined}
        aria-current={active ? 'page' : undefined}
        onClick={onNavigate}
        onPointerEnter={() => warm(t.href)}
        onFocus={() => warm(t.href)}
        className={cn(ROW, active && ROW_ACTIVE, opts.railActive && 'sb-parent-active')}
      >
        <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        <span className="sb-label flex-1 truncate">{t.label}</span>
        {t.step && (
          <span data-step aria-hidden className="sb-label text-[12px] font-normal text-fg-24 tabular-nums">
            {t.step}
          </span>
        )}
        {t.href === APPROVALS_HREF && <NavBadge count={pending} className="sb-badge" />}
      </Link>
    )
  }

  return (
    <nav aria-label="Main" className="flex flex-col gap-3.5">
      {SIDEBAR.map((g) => (
        <section key={g.id} aria-label={g.title ?? 'Main'} className="flex flex-col gap-px">
          {g.title &&
            (g.collapsible ? (
              <button
                type="button"
                aria-expanded={volume}
                aria-controls={`sb-${g.id}`}
                onClick={() => setVolume((v) => !v)}
                className="sb-label flex h-6 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-fg-46 outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-ring"
              >
                {g.title}
                <ChevronDown aria-hidden className={cn('size-3.5 transition-transform', !volume && '-rotate-90')} strokeWidth={1.75} />
              </button>
            ) : (
              <p className="sb-label flex h-6 items-center px-2 text-[12px] font-medium text-fg-46">{g.title}</p>
            ))}
          <div id={`sb-${g.id}`} className={cn('flex flex-col gap-px', g.collapsible && !volume && 'sb-collapsed-group hidden')}>
            {g.tabs.map((t) =>
              t.href === '/signals' ? (
                <div key={t.href} className="flex flex-col gap-px">
                  {link(t, { current: false, railActive: signalSub !== null })}
                  <ul aria-label="Signals sources" className="sb-sub relative ml-[15px] flex flex-col gap-px border-l border-border pl-3">
                    {SIGNAL_SUBS.map((s) => {
                      const active = signalSub === s.id
                      return (
                        <li key={s.id}>
                          <Link
                            href={s.href}
                            aria-current={active ? 'page' : undefined}
                            onClick={onNavigate}
                            onPointerEnter={() => warm(s.href)}
                            className={cn('flex h-7 items-center rounded-lg px-2 text-[13px] font-medium text-fg-46 outline-none transition-colors hover:bg-secondary hover:text-fg focus-visible:ring-2 focus-visible:ring-ring', active && ROW_ACTIVE, active && 'font-medium')}
                          >
                            {s.label}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : t.href === JOBHUNT_PAGE.href ? (
                <div key={t.href} className="flex flex-col gap-px">
                  {link(t, { current: onJobhunt && tierNow === null, railActive: onJobhunt })}
                  <ul aria-label="Job hunt tiers" className="sb-sub relative ml-[15px] flex flex-col gap-px border-l border-border pl-3">
                    {JOBHUNT_TIERS.map((s) => {
                      const active = tierNow === s.tier
                      return (
                        <li key={s.tier}>
                          <Link
                            href={s.href}
                            aria-current={active ? 'page' : undefined}
                            onClick={onNavigate}
                            onPointerEnter={() => warm(s.href)}
                            className={cn('flex h-7 items-center rounded-lg px-2 text-[13px] font-medium text-fg-46 outline-none transition-colors hover:bg-secondary hover:text-fg focus-visible:ring-2 focus-visible:ring-ring', active && ROW_ACTIVE)}
                          >
                            {s.label}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : (
                link(t)
              )
            )}
          </div>
        </section>
      ))}
    </nav>
  )
}

/** The logo and wordmark, linking home. */
export function Brand({ className }: { className?: string }) {
  return (
    <Link href="/today" className={cn('brand shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring', className)} aria-label="Lume home">
      <LumeMark className="h-4 w-auto shrink-0 text-fg" />
      <span className="sb-label">lume</span>
    </Link>
  )
}

/** The fixed left sidebar (sm and up): 264px, or a 64px icon rail when collapsed. */
export function Sidebar({ pathname, warm, pending, collapsed, onToggle }: { pathname: string; warm: (href: string) => void; pending: number; collapsed: boolean; onToggle: () => void }) {
  return (
    <aside aria-label="Sidebar" data-collapsed={collapsed ? '1' : '0'} className="sb-desktop fixed inset-y-0 left-0 z-30 flex h-dvh w-(--sidebar-w) flex-col bg-sidebar max-sm:hidden">
      <div className="sb-head flex h-11 shrink-0 items-center justify-between gap-2 px-3">
        <Brand />
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="sb-toggle grid size-8 shrink-0 place-items-center rounded-lg border border-border text-fg-46 outline-none transition-colors hover:bg-secondary hover:text-fg focus-visible:ring-2 focus-visible:ring-ring"
        >
          <IconSwap
            className="sb-swap size-4"
            a={<PanelLeftClose className="size-4" strokeWidth={1.75} />}
            b={<PanelLeftOpen className="size-4" strokeWidth={1.75} />}
            aClass="sb-to-close"
            bClass="sb-to-open opacity-0 blur-[4px]"
          />
        </button>
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-4">
        <SidebarNav pathname={pathname} warm={warm} pending={pending} />
      </div>
    </aside>
  )
}
