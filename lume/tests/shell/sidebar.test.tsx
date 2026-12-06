// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react'

vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: 'dark', setTheme: vi.fn() }) }))

import { AppHeader, Breadcrumb } from '@/components/shell/AppHeader'
import { Sidebar } from '@/components/shell/Sidebar'
import { SIDEBAR, SIGNAL_SUBS, breadcrumbFor } from '@/components/shell/nav'
import { SIDEBAR_KEY, readCollapsed, useSidebarCollapsed, writeCollapsed } from '@/components/shell/sidebarState'

/** jsdom's storage is not always usable under vitest: a plain in-memory stand-in. */
function memoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() {
      return m.size
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  }
}

beforeEach(() => {
  Object.defineProperty(window, 'localStorage', { value: memoryStorage(), configurable: true })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete document.documentElement.dataset.sidebar
})

const sidebar = (pathname = '/today', pending = 0, collapsed = false, onToggle = vi.fn()) =>
  render(<Sidebar pathname={pathname} warm={vi.fn()} pending={pending} collapsed={collapsed} onToggle={onToggle} />)

describe('navigation structure', () => {
  it('groups in order: main (no heading), Volume (collapsible), More, Admin', () => {
    expect(SIDEBAR.map((g) => [g.id, g.title ?? null, !!g.collapsible])).toEqual([
      ['main', null, false],
      ['volume', 'Volume', true],
      ['more', 'More', false],
      ['jobhunt', 'Job hunt', false],
      ['admin', 'Admin', false],
    ])
    expect(SIDEBAR[0].tabs.map((t) => t.label)).toEqual(['Today', 'Live', 'Signals', 'Pipeline', 'Replies', 'Agent'])
    expect(SIDEBAR[1].tabs.map((t) => t.label)).toEqual(['Import', 'Leads', 'Progress', 'Rotate', 'Campaigns'])
    expect(SIDEBAR[2].tabs.map((t) => t.label)).toEqual(['Calendar', 'Overview', 'Approvals'])
    expect(SIDEBAR[3].tabs.map((t) => t.label)).toEqual(['Pipeline', 'Open tracker'])
    expect(SIDEBAR[4].tabs.map((t) => t.label)).toEqual(['Playground', 'Operator', 'Settings'])
  })

  it('Signals has its five source tabs as sub-items, at the existing URLs', () => {
    expect(SIGNAL_SUBS.map((t) => [t.label, t.href])).toEqual([
      ['All', '/signals'],
      ['Post comments', '/signals/comments'],
      ['Reddit', '/signals/reddit'],
      ['Hiring', '/signals/hiring'],
      ['Influencers', '/signals/influencers'],
    ])
  })

  it('every page keeps its URL and Alt shortcut', () => {
    const all = SIDEBAR.flatMap((g) => g.tabs)
    expect(all.find((t) => t.label === 'Pipeline')?.href).toBe('/crm')
    expect(all.find((t) => t.label === 'Approvals')?.href).toBe('/actions')
    expect(all.find((t) => t.label === 'Import')?.key).toBe('1')
    expect(all.find((t) => t.label === 'Rotate')?.key).toBe('T')
  })
})

describe('Sidebar', () => {
  it('renders the groups with their headings, Volume step numbers and the Signals sub-items', () => {
    sidebar()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const h of ['Volume', 'More', 'Admin']) expect(within(nav).getByText(h)).toBeTruthy()
    const subs = within(nav).getByRole('list', { name: 'Signals sources' })
    expect(within(subs).getAllByRole('link').map((a) => a.textContent)).toEqual(['All', 'Post comments', 'Reddit', 'Hiring', 'Influencers'])
    // Volume is collapsed off its pages; opening it shows 1-5 as quiet badges.
    expect(document.getElementById('sb-volume')!.className).toContain('hidden')
    fireEvent.click(within(nav).getByRole('button', { name: /Volume/ }))
    expect(document.getElementById('sb-volume')!.className).not.toContain('hidden')
    const steps = [...nav.querySelectorAll('[data-step]')].map((e) => e.textContent)
    expect(steps).toEqual(['1', '2–3', '4', '5'])
  })

  it('Job hunt sits between More and Admin: Pipeline opens /jobhunt in Lume, three tier sub-items, then the tracker as a new-tab link through the owner hop, no key in the page', () => {
    sidebar()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const headings = [...nav.querySelectorAll('section > p')].map((p) => p.textContent)
    expect(headings).toEqual(['More', 'Job hunt', 'Admin'])
    const section = within(nav).getByRole('region', { name: 'Job hunt' })
    const pipeline = within(section).getByRole('link', { name: 'Pipeline' })
    expect(pipeline.getAttribute('href')).toBe('/jobhunt')
    expect(pipeline.getAttribute('target')).toBeNull()
    const tiers = within(section).getByRole('list', { name: 'Job hunt tiers' })
    expect(within(tiers).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Tier 1 · GTM Eng', '/jobhunt?tier=tier1'],
      ['Tier 2 · SDR/BDR', '/jobhunt?tier=tier2'],
      ['Tier 3 · RevOps', '/jobhunt?tier=tier3'],
    ])
    const a = within(section).getByRole('link', { name: /Open tracker/ })
    expect(a.getAttribute('href')).toBe('/jobhunt/open?to=%2F')
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.getAttribute('rel')).toContain('noopener')
    expect(a.querySelector('[data-external]')).toBeTruthy()
    expect(a.getAttribute('aria-current')).toBeNull()
    // Last item of the group, and the icon takes Lume's colours (no orange accent).
    const links = within(section).getAllByRole('link')
    expect(links[links.length - 1]).toBe(a)
    expect(a.querySelector('svg')!.getAttribute('style')).toBeNull()
    expect(document.body.innerHTML).not.toContain('/k/')
  })

  it('on /jobhunt Pipeline is the current page; the breadcrumb reads Job hunt › Pipeline', () => {
    sidebar('/jobhunt')
    const section = screen.getByRole('region', { name: 'Job hunt' })
    expect(within(section).getByRole('link', { name: 'Pipeline' }).getAttribute('aria-current')).toBe('page')
    expect(breadcrumbFor('/jobhunt')).toMatchObject({ section: 'Job hunt', page: 'Pipeline' })
  })

  it('the collapsed rail keeps the tracker icon and hides its label and arrow with the other labels', () => {
    sidebar('/today', 0, true)
    const a = screen.getByRole('link', { name: /Open tracker.*new tab/ })
    expect(a.querySelector('.sb-label')).toBeTruthy()
    expect(a.querySelector('[data-external]')!.getAttribute('class')).toContain('sb-label')
    expect(a.querySelector('svg')).toBeTruthy()
  })

  it('opens Volume by itself on a Volume page and marks that item current', () => {
    sidebar('/progress')
    const link = screen.getByRole('link', { name: /Progress/ })
    expect(link.getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('button', { name: /Volume/ }).getAttribute('aria-expanded')).toBe('true')
  })

  it('marks one item current: a Signals tab lights its sub-item, not the parent', () => {
    sidebar('/signals/hiring')
    expect(screen.getByRole('link', { name: 'Hiring' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Signals' }).getAttribute('aria-current')).toBeNull()
    expect(screen.getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page')).toHaveLength(1)
  })

  it('the active item is a lighter pill, not the accent fill', () => {
    sidebar('/today')
    const cls = screen.getByRole('link', { name: 'Today' }).className
    expect(cls).toContain('bg-surface-2')
    expect(cls).not.toContain('bg-primary')
  })

  it('shows the waiting count on Replies only when something is waiting', () => {
    const { unmount } = sidebar('/today', 0)
    expect(document.querySelector('[data-nav-badge]')).toBeNull()
    unmount()
    sidebar('/today', 3)
    const replies = screen.getByRole('link', { name: /Replies/ })
    expect(within(replies).getByText('3')).toBeTruthy()
    expect(replies.querySelector('[data-nav-badge]')).toBeTruthy()
  })

  it('the collapse control reports and flips the state', () => {
    const onToggle = vi.fn()
    const { rerender } = sidebar('/today', 0, false, onToggle)
    const btn = screen.getByRole('button', { name: 'Collapse sidebar' })
    expect(btn.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(btn)
    expect(onToggle).toHaveBeenCalledTimes(1)
    rerender(<Sidebar pathname="/today" warm={vi.fn()} pending={0} collapsed onToggle={onToggle} />)
    expect(screen.getByRole('button', { name: 'Expand sidebar' }).getAttribute('aria-expanded')).toBe('false')
  })
})

describe('collapsed-state memory', () => {
  it('writes to localStorage and to <html data-sidebar>', () => {
    expect(readCollapsed()).toBe(false)
    writeCollapsed(true)
    expect(window.localStorage.getItem(SIDEBAR_KEY)).toBe('1')
    expect(document.documentElement.dataset.sidebar).toBe('collapsed')
    expect(readCollapsed()).toBe(true)
    writeCollapsed(false)
    expect(window.localStorage.getItem(SIDEBAR_KEY)).toBe('0')
    expect(document.documentElement.dataset.sidebar).toBeUndefined()
  })

  it('the hook restores the remembered state on mount and remembers changes', () => {
    window.localStorage.setItem(SIDEBAR_KEY, '1')
    const { result } = renderHook(() => useSidebarCollapsed())
    expect(result.current[0]).toBe(true)
    expect(document.documentElement.dataset.sidebar).toBe('collapsed')
    act(() => result.current[1](false))
    expect(result.current[0]).toBe(false)
    expect(window.localStorage.getItem(SIDEBAR_KEY)).toBe('0')
  })

  it('blocked storage means expanded and never throws', () => {
    const blocked = () => {
      throw new Error('blocked')
    }
    Object.defineProperty(window, 'localStorage', { value: { getItem: blocked, setItem: blocked }, configurable: true })
    expect(readCollapsed()).toBe(false)
    expect(() => writeCollapsed(true)).not.toThrow()
    expect(document.documentElement.dataset.sidebar).toBe('collapsed')
  })
})

describe('breadcrumb', () => {
  it('names section › page for each group', () => {
    expect(breadcrumbFor('/today')).toMatchObject({ section: 'Workspace', page: 'Today' })
    expect(breadcrumbFor('/crm')).toMatchObject({ section: 'Workspace', page: 'Pipeline' })
    expect(breadcrumbFor('/crm/anything')).toMatchObject({ page: 'Pipeline' })
    expect(breadcrumbFor('/progress')).toMatchObject({ section: 'Volume', page: 'Progress' })
    expect(breadcrumbFor('/import/leads')).toMatchObject({ section: 'Volume', page: 'Leads' })
    expect(breadcrumbFor('/calendar')).toMatchObject({ section: 'More', page: 'Calendar' })
    expect(breadcrumbFor('/settings/budget')).toMatchObject({ section: 'Admin', page: 'Settings' })
  })

  it('Signals crumbs carry the source tab', () => {
    expect(breadcrumbFor('/signals')).toMatchObject({ section: 'Signals', page: 'All' })
    expect(breadcrumbFor('/signals/hiring')).toMatchObject({ section: 'Signals', page: 'Hiring' })
    expect(breadcrumbFor('/signals/comments')).toMatchObject({ section: 'Signals', page: 'Post comments' })
  })

  it('is null off the menu, and the component then shows just Lume', () => {
    expect(breadcrumbFor('/design')).toBeNull()
    render(<Breadcrumb pathname="/design" />)
    expect(screen.getByText('Lume')).toBeTruthy()
  })

  it('renders the page with its icon as the current location', () => {
    const { container } = render(<Breadcrumb pathname="/replies" />)
    expect(container.querySelector('[data-crumb-section]')?.textContent).toBe('Workspace')
    const page = container.querySelector('[data-crumb-page]')!
    expect(page.textContent).toBe('Replies')
    expect(page.getAttribute('aria-current')).toBe('page')
    expect(page.querySelector('svg')).toBeTruthy()
  })
})

describe('AppHeader', () => {
  it('has the breadcrumb, search that opens the palette, the theme toggle and the drawer button', () => {
    const on = vi.fn()
    const menu = vi.fn()
    window.addEventListener('lume:open-palette', on)
    render(<AppHeader pathname="/today" operator="Roofers" onMenu={menu} />)
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy()
    expect(screen.getByText('Operator:').textContent).toBe('Operator: Roofers')
    expect(screen.getByRole('button', { name: 'Toggle colour theme' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(on).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))
    expect(menu).toHaveBeenCalledTimes(1)
    window.removeEventListener('lume:open-palette', on)
  })

  it('shows no operator chip for the owner', () => {
    render(<AppHeader pathname="/today" onMenu={vi.fn()} />)
    expect(screen.queryByText('Operator:')).toBeNull()
  })
})

describe('Live in the navigation', () => {
  it('sits directly under Today in the first group and has its own breadcrumb', () => {
    expect(SIDEBAR[0].tabs.slice(0, 2).map((t) => t.label)).toEqual(['Today', 'Live'])
    expect(breadcrumbFor('/live')).toMatchObject({ section: 'Workspace', page: 'Live' })
  })
})
