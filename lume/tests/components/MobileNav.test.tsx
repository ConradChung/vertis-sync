// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'

vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: 'dark', setTheme: vi.fn() }) }))

import { MobileNav } from '@/components/shell/MobileNav'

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

  it('More opens the navigation drawer (one nav surface, the same as the header button); it never changes its label', () => {
    const onMore = vi.fn()
    const { rerender } = render(<MobileNav pathname="/today" warm={vi.fn()} onMore={onMore} />)
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    expect(onMore).toHaveBeenCalledTimes(1)
    // On a page that lives under More the button is lit, but the bar reads the same on every page.
    rerender(<MobileNav pathname="/playground" warm={vi.fn()} onMore={onMore} />)
    const more = within(screen.getByRole('navigation', { name: 'Primary' })).getByRole('button', { name: 'More' })
    expect(more.className).toContain('bg-surface-2')
  })

  it('the agent chat (/agent) keeps the same bottom bar as every page, and sets <html data-chat> while there', () => {
    const { rerender, unmount } = render(<MobileNav pathname="/agent" warm={vi.fn()} />)
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeTruthy()
    expect(document.documentElement.dataset.chat).toBe('1')
    rerender(<MobileNav pathname="/overview" warm={vi.fn()} />)
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeTruthy()
    expect(document.documentElement.dataset.chat).toBeUndefined()
    rerender(<MobileNav pathname="/agent" warm={vi.fn()} />)
    unmount()
    expect(document.documentElement.dataset.chat).toBeUndefined()
  })
})
