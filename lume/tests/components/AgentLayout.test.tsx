// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/agent',
  useSearchParams: () => new URLSearchParams(),
}))

import { AgentChat } from '@/components/agent/AgentChat'

class RO {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: q.includes('min-width'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = () => {}
  vi.stubGlobal('ResizeObserver', RO)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/agent/conversations') return Response.json({ conversations: [] })
      if (url === '/api/agent/skills') return Response.json({ skills: [] })
      return Response.json({})
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** Regression (agent history hidden under the sidebar): the agent was `fixed inset-0`, so it positioned
 *  against the window and slid under the app sidebar. It must flow inside the shell's panel instead. */
describe('Agent layout sits inside the app panel', () => {
  it('the desktop root flows in the panel and the history aside is not window-positioned', async () => {
    const { container } = render(<AgentChat />)
    const aside = await waitFor(() => {
      const a = container.querySelector('aside')
      if (!a) throw new Error('no history aside')
      return a
    })
    const root = aside.parentElement as HTMLElement
    expect(root.className).toContain('panel-fill')
    for (const el of [root, aside]) {
      const cls = el.className.split(/\s+/)
      expect(cls.filter((c) => /(^|:)(fixed|absolute)$/.test(c) && !c.startsWith('max-sm:'))).toEqual([])
      expect(cls.filter((c) => /(^|:)(inset-0|left-0|-ml-|-left-|inset-x-0)/.test(c) && !c.startsWith('max-sm:'))).toEqual([])
    }
  })

  it('the Agent route files do not pin themselves to the window', () => {
    for (const f of ['app/(app)/agent/page.tsx', 'app/(app)/agent/loading.tsx']) {
      expect(readFileSync(f, 'utf8')).not.toMatch(/fixed inset-0/)
    }
  })

  it('.panel-fill cancels the shell padding and takes the panel height (viewport - frame - header)', () => {
    const css = readFileSync('app/globals.css', 'utf8')
    const block = css.slice(css.indexOf('.panel-fill'), css.indexOf('.panel-fill') + 300)
    expect(block).toContain('margin: -16px -20px -24px')
    expect(block).toContain('calc(100dvh - 18px - var(--topbar-h))')
  })
})
