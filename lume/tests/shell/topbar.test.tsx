// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'

let path = '/today'
vi.mock('next/navigation', () => ({ usePathname: () => path, useRouter: () => ({ push: vi.fn() }), useSearchParams: () => null }))
vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: 'dark', setTheme: vi.fn() }) }))
vi.mock('swr', () => ({ useSWRConfig: () => ({ cache: new Map(), mutate: vi.fn() }) }))
vi.mock('@/hooks/usePendingCount', () => ({ usePendingCount: () => 2 }))
vi.mock('@/lib/prefetch/tabs', () => ({ prefetchTab: vi.fn(), TAB_KEYS: {} }))
vi.mock('@/components/shell/CommandPalette', () => ({ CommandPalette: () => null }))

import { TopBar } from '@/components/shell/TopBar'

afterEach(() => {
  cleanup()
  path = '/today'
})

describe('TopBar (the app frame)', () => {
  it('renders the sidebar, the header with the breadcrumb and the page', () => {
    render(
      <TopBar operator="Roofers">
        <main>page body</main>
      </TopBar>
    )
    expect(screen.getByRole('complementary', { name: 'Sidebar' })).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' }).textContent).toContain('Today')
    expect(screen.getByText('page body')).toBeTruthy()
    expect(screen.getByText('Operator:').textContent).toBe('Operator: Roofers')
  })

  it('the header button opens the phone drawer with the same navigation', () => {
    path = '/signals/hiring'
    render(<TopBar />)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))
    const drawer = screen.getByRole('dialog')
    const nav = within(drawer).getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Hiring' }).getAttribute('aria-current')).toBe('page')
    expect(within(nav).getByRole('link', { name: /Replies/ })).toBeTruthy()
  })

  it('the phone header always shows the section, on every page (Signals › All, never "All" alone)', () => {
    for (const [p, section] of [['/signals', 'Signals'], ['/crm', 'Workspace'], ['/progress', 'Volume'], ['/settings', 'Admin']]) {
      path = p
      const { unmount } = render(<TopBar />)
      const s = screen.getByRole('navigation', { name: 'Breadcrumb' }).querySelector('[data-crumb-section]')
      expect(s?.textContent).toBe(section)
      expect(s?.className).not.toContain('max-sm:hidden')
      unmount()
    }
  })

  it('the bottom bar More button opens the same drawer as the header button', () => {
    render(<TopBar />)
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    expect(within(screen.getByRole('dialog')).getByRole('navigation', { name: 'Main' })).toBeTruthy()
  })
})
