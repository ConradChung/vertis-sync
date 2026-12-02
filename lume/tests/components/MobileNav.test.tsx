// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'

vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: 'dark', setTheme: vi.fn() }) }))

import { MobileNav } from '@/components/shell/MobileNav'
import { TABS } from '@/components/shell/tabs'

afterEach(cleanup)

describe('MobileNav (phones)', () => {
  it('shows the five primary tabs plus More in the bottom bar, marking the current page', () => {
    render(<MobileNav pathname="/agent/projects/p1" warm={vi.fn()} />)
    const bar = screen.getByRole('navigation', { name: 'Primary' })
    const links = within(bar).getAllByRole('link').map((a) => a.textContent)
    expect(links).toEqual(['Today', 'Signals', 'Pipeline', 'Replies', 'Agent'])
    expect(within(bar).getByRole('link', { name: 'Agent' }).getAttribute('aria-current')).toBe('page')
    expect(within(bar).getByRole('button', { name: 'More' })).toBeTruthy()
    // Flat bar sitting at the very bottom (the safe area is its own padding), not floating above it.
    expect(bar.className).toContain('bottom-0')
    expect(bar.className).not.toContain('rounded')
  })

  it('shows the waiting count on the Replies tab only when something is waiting', () => {
    const { rerender } = render(<MobileNav pathname="/today" warm={vi.fn()} pending={0} />)
    expect(document.querySelector('[data-nav-badge]')).toBeNull()
    rerender(<MobileNav pathname="/today" warm={vi.fn()} pending={4} />)
    expect(within(screen.getByRole('link', { name: /Replies/ })).getByText('4')).toBeTruthy()
  })

  it('opens More with every other tab, and labels the button with a secondary page when on one', () => {
    const { rerender } = render(<MobileNav pathname="/today" warm={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    for (const t of TABS.filter((x) => !x.primary)) expect(screen.getByRole('link', { name: new RegExp(`${t.label}$`) })).toBeTruthy()
    // The sheet holds the Volume group (numbered flow, Rotate in place), More and Admin.
    expect(screen.getByText('Volume')).toBeTruthy()
    expect(screen.getByText('More', { selector: 'p' })).toBeTruthy()
    expect(screen.getByText('Admin')).toBeTruthy()
    rerender(<MobileNav pathname="/playground" warm={vi.fn()} />)
    expect(within(screen.getByRole('navigation', { name: 'Primary' })).getByRole('button', { name: 'Playground' })).toBeTruthy()
  })

  it('the agent chat (/agent) gets the whole phone screen: no bottom bar, and <html data-chat> while there', () => {
    const { rerender, unmount } = render(<MobileNav pathname="/agent" warm={vi.fn()} />)
    expect(screen.queryByRole('navigation', { name: 'Primary' })).toBeNull()
    expect(document.documentElement.dataset.chat).toBe('1')
    rerender(<MobileNav pathname="/overview" warm={vi.fn()} />)
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeTruthy()
    expect(document.documentElement.dataset.chat).toBeUndefined()
    rerender(<MobileNav pathname="/agent" warm={vi.fn()} />)
    unmount()
    expect(document.documentElement.dataset.chat).toBeUndefined()
  })
})
