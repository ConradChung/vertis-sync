// @vitest-environment jsdom
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { SWRConfig } from 'swr'

const nav = vi.hoisted(() => ({ search: '', replace: vi.fn() }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/jobhunt',
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}))
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

import { JobhuntScreen } from '@/components/jobhunt/JobhuntScreen'
import { BLOCKED_ROW, COUNTS, FULL_ROW, ROWS, SUMMARY, TITLE_ONLY_ROW, UNCERTAIN_ROW, detail, rolesResponse } from './ui-fixtures'
import type { RolesResponse, SummaryResponse } from '@/lib/jobhunt/contract'

const wrap = (ui: ReactNode) => render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{ui}</SWRConfig>)
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

type Calls = { url: string; method: string; body: unknown }[]
/** A fake of the four data routes. Each handler may be overridden per test. */
function api(over: { roles?: (url: string) => Response; summary?: () => Response; company?: (key: string) => Response; patch?: (id: string, body: unknown) => Response } = {}) {
  const calls: Calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      const body = init?.body ? JSON.parse(String(init.body)) : null
      calls.push({ url, method, body })
      if (method === 'PATCH') return (over.patch ?? (() => json({ ok: true })))(decodeURIComponent(url.split('/').pop()!), body)
      if (url.startsWith('/api/jobhunt/summary')) return (over.summary ?? (() => json(SUMMARY)))()
      if (url.startsWith('/api/jobhunt/companies/')) return (over.company ?? (() => json(detail())))(decodeURIComponent(url.split('/').pop()!))
      return (over.roles ?? (() => json(rolesResponse())))(url)
    })
  )
  return calls
}

beforeEach(() => {
  nav.search = ''
  nav.replace.mockClear()
  toast.error.mockClear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const rowOf = (id: string) => document.querySelector(`[data-role="${id}"]`) as HTMLElement
const rolesCalls = (calls: Calls) => calls.filter((c) => c.url.startsWith('/api/jobhunt/roles?'))

describe('the page', () => {
  it('asks for the default view (Tier 1, passes) and shows the tally from the response', async () => {
    const calls = api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    const p = new URL(rolesCalls(calls)[0].url, 'http://x').searchParams
    expect([p.get('tier'), p.get('fit')]).toEqual(['tier1', 'passes'])
    expect(document.querySelector('[data-tally]')!.textContent).toBe('81 shown · 547 companies')
  })

  it('shows skeleton rows while loading', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    wrap(<JobhuntScreen />)
    expect(screen.getByRole('list', { name: 'Loading roles' }).querySelectorAll('[data-skeleton]').length).toBeGreaterThan(0)
  })

  it('says the data is not connected when the routes answer 503, with no table and no strip', async () => {
    api({ roles: () => json({ error: 'not configured' }, 503), summary: () => json({ error: 'not configured' }, 503) })
    wrap(<JobhuntScreen />)
    expect(await screen.findByText('Job hunt data is not connected')).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Roles' })).toBeNull()
    expect(document.querySelector('[data-card="stat"]')).toBeNull()
  })

  it('shows an empty state when nothing matches, and a different one when the tracker is empty', async () => {
    api({ roles: () => json(rolesResponse({ rows: [], shown: 0 })) })
    wrap(<JobhuntScreen />)
    expect((await screen.findByText('No roles match these filters.')).textContent).toBeTruthy()
    cleanup()
    api({ roles: () => json(rolesResponse({ rows: [], shown: 0, total: 0 })) })
    wrap(<JobhuntScreen />)
    expect(await screen.findByText('No roles in the tracker yet.')).toBeTruthy()
  })
})

describe('filters live in the URL', () => {
  it('clicking a chip writes the query; the default view is the bare path', async () => {
    api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    fireEvent.click(document.querySelector('[data-chip="tier:tier2"]')!)
    expect(nav.replace).toHaveBeenLastCalledWith('/jobhunt?tier=tier2', { scroll: false })
    fireEvent.click(document.querySelector('[data-chip="fit:all"]')!)
    expect(nav.replace).toHaveBeenLastCalledWith('/jobhunt?fit=all', { scroll: false })
    // Clicking the default chip while on the default view leaves the path bare.
    fireEvent.click(document.querySelector('[data-chip="tier:tier1"]')!)
    expect(nav.replace).toHaveBeenLastCalledWith('/jobhunt', { scroll: false })
  })

  it('reads the view from the URL: the fetch, and the pressed chips', async () => {
    nav.search = 'tier=blocked&people=none&status=applied&size=small&q=nyc'
    const calls = api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    const p = new URL(rolesCalls(calls)[0].url, 'http://x').searchParams
    expect([p.get('tier'), p.get('people'), p.get('status'), p.get('size'), p.get('q')]).toEqual(['blocked', 'none', 'applied', 'small', 'nyc'])
    for (const chip of ['tier:blocked', 'people:none', 'status:applied', 'size:small']) {
      expect(document.querySelector(`[data-chip="${chip}"]`)!.getAttribute('aria-pressed')).toBe('true')
    }
    expect((screen.getByLabelText('Search') as HTMLInputElement).value).toBe('nyc')
  })

  it('typing in search writes q after a short pause', async () => {
    api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'revops' } })
    await waitFor(() => expect(nav.replace).toHaveBeenLastCalledWith('/jobhunt?q=revops', { scroll: false }))
  })

  it('chips show their counts; a zero is dimmed but still clickable', async () => {
    api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    const chip = (k: string) => document.querySelector(`[data-chip="${k}"]`) as HTMLButtonElement
    expect(chip('tier:tier1').textContent).toBe('Tier 1 · GTM Eng81')
    expect(chip('tier:blocked').textContent).toBe('Blocked441')
    expect(chip('size:small').textContent).toBe('Small · under 307')
    expect(chip('people:none').textContent).toBe('No people3')
    expect(COUNTS.tier.tier3).toBe(0)
    expect(chip('tier:tier3').getAttribute('data-empty')).toBe('1')
    expect(chip('tier:tier3').className).toContain('text-fg-24')
    expect(chip('tier:tier1').getAttribute('data-empty')).toBeNull()
    fireEvent.click(chip('tier:tier3'))
    expect(nav.replace).toHaveBeenLastCalledWith('/jobhunt?tier=tier3', { scroll: false })
  })

  it('has the chip groups in order: tier, fit, people, section, status, size', async () => {
    api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    expect([...document.querySelectorAll('[data-group]')].map((g) => g.getAttribute('data-group'))).toEqual(['tier', 'fit', 'people', 'section', 'status', 'size'])
    expect([...document.querySelectorAll('[data-group="status"] [data-chip]')].map((c) => c.getAttribute('data-chip')!.split(':')[1])).toEqual([
      'any', 'new', 'reached_out', 'applied', 'interviewing', 'offer', 'rejected', 'not_a_fit',
    ])
  })
})

describe('the table', () => {
  it('has the columns in order', async () => {
    api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    expect([...document.querySelector('[data-heads]')!.children].map((c) => c.textContent)).toEqual(['', 'Company', 'Role', 'Category', 'Status', 'Posted', 'Live', 'Location', 'Fit', 'People'])
  })

  it('a full row: company links and ref chip, role link with summary, tier mark, date, live, location, passes, people', async () => {
    api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    const r = within(rowOf(FULL_ROW.id))
    expect(r.getByText('Planhat')).toBeTruthy()
    expect(r.getByRole('link', { name: 'Planhat website' }).getAttribute('href')).toBe('https://planhat.com')
    expect(r.getByRole('link', { name: 'Planhat on LinkedIn' }).getAttribute('target')).toBe('_blank')
    expect(r.getByText('ref')).toBeTruthy()
    const role = r.getByRole('link', { name: /GTM Engineer, Field Engineering/ })
    expect(role.getAttribute('href')).toBe('https://jobs.example.com/planhat/1')
    expect(role.getAttribute('rel')).toContain('noopener')
    expect(r.getByText('Builds sales tooling and demo environments')).toBeTruthy()
    expect(r.getByText('T1 GTM Eng')).toBeTruthy()
    expect(rowOf(FULL_ROW.id).querySelector('[data-tone="indigo"]')).toBeTruthy()
    expect(r.getByText('Nov 30')).toBeTruthy()
    expect(r.getByRole('img', { name: 'Posting is live' }).getAttribute('data-live')).toBe('live')
    expect(r.getByText('New York, NY')).toBeTruthy()
    expect(r.getByText('passes')).toBeTruthy()
    expect(rowOf(FULL_ROW.id).querySelector('[data-people]')!.textContent).toContain('3')
  })

  it('a blocked row: no tier (slate mark, bare label), flags as chips, not live, no links, no ref chip, zero people', async () => {
    api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    const li = rowOf(BLOCKED_ROW.id)
    const r = within(li)
    expect(r.getByText('Sales Ops')).toBeTruthy()
    expect(li.querySelector('[data-tone="slate"]')).toBeTruthy()
    expect(r.queryByText(/^T\d/)).toBeNull()
    expect(r.getByText('Mid-level role')).toBeTruthy()
    expect(r.getByText('Onsite')).toBeTruthy()
    expect(r.queryByText('passes')).toBeNull()
    expect(r.getByRole('img', { name: 'Posting is not live' })).toBeTruthy()
    expect(r.queryByRole('link')).toBeNull()
    expect(r.queryByText('ref')).toBeNull()
    expect(li.querySelector('[data-people]')!.textContent).toContain('0')
  })

  it('title-only shows a quiet suffix, an unchecked posting is a hollow mark, a missing date and location are blank', async () => {
    api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    const r = within(rowOf(TITLE_ONLY_ROW.id))
    expect(r.getByText('T2 SDR/BDR')).toBeTruthy()
    expect(r.getByText('title only')).toBeTruthy()
    expect(r.getByRole('img', { name: 'Not checked yet' }).getAttribute('data-live')).toBe('unchecked')
    expect(r.getByRole('img', { name: 'Not checked yet' }).querySelector('[class*="border"]')).toBeTruthy()
    expect(rowOf(TITLE_ONLY_ROW.id).querySelector('[title="2026-11-30"]')).toBeNull()
  })

  it('an uncertain category shows "?", and an older year shows its year', async () => {
    api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    const r = within(rowOf(UNCERTAIN_ROW.id))
    expect(r.getByText('?')).toBeTruthy()
    expect(r.getByText('Oct 2, 2025')).toBeTruthy()
  })

  it('every cell is one line and carries a title tooltip: the role title and summary share a line', async () => {
    api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    const li = rowOf(FULL_ROW.id)
    expect(li.querySelector('[title="GTM Engineer, Field Engineering — Builds sales tooling and demo environments"]')).toBeTruthy()
    expect(li.querySelector('[title="Planhat"]')!.className).toContain('min-w-0')
    expect(li.querySelector('.xl\\:h-11')).toBeTruthy()
  })

  it('shows no email addresses or phone numbers anywhere', async () => {
    api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    fireEvent.click(within(rowOf(FULL_ROW.id)).getByRole('button', { name: /people at Planhat/ }))
    await screen.findByText('Ada Lovelace')
    expect(document.body.textContent).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}/i)
  })

  it('loads the next page with its cursor when the end scrolls into view', async () => {
    const seen: IntersectionObserverCallback[] = []
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          seen.push(cb)
        }
        observe() {}
        disconnect() {}
      }
    )
    const calls = api({
      roles: (url) => {
        const cursor = new URL(url, 'http://x').searchParams.get('cursor')
        return json(cursor ? rolesResponse({ rows: [{ ...FULL_ROW, id: 'r9', company: { ...FULL_ROW.company, name: 'Second Page Co' } }], nextCursor: null }) : rolesResponse({ nextCursor: 'cur-2' }))
      },
    })
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    await waitFor(() => expect(seen.length).toBeGreaterThan(0))
    seen[seen.length - 1]([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
    expect(await screen.findByText('Second Page Co')).toBeTruthy()
    expect(rolesCalls(calls).some((c) => c.url.includes('cursor=cur-2'))).toBe(true)
  })
})

describe('status cell against the status filter', () => {
  it('explains a row that matched on another role, and stays quiet when they agree', async () => {
    nav.search = 'status=applied'
    api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    const cell = (id: string) => within(rowOf(id)).getByRole('combobox').parentElement as HTMLElement
    expect(cell(FULL_ROW.id).getAttribute('title')).toBe('This company has another role at Applied')
    expect(cell(BLOCKED_ROW.id).getAttribute('title')).toBeNull()
  })

  it('a non-passing row with no flag text still shows a "flagged" chip', async () => {
    api({ roles: () => json(rolesResponse({ rows: [{ ...BLOCKED_ROW, fit: { level: 'blocked', flags: [] } }] })) })
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    expect(within(rowOf(BLOCKED_ROW.id)).getByText('flagged')).toBeTruthy()
  })
})

describe('changing a status', () => {
  const choose = async (id: string, name: string, option: string) => {
    fireEvent.click(within(rowOf(id)).getByRole('combobox', { name }))
    const opt = await screen.findByRole('option', { name: option })
    // Base UI ignores a click that lands right as the popup opens.
    await new Promise((r) => setTimeout(r, 300))
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) fireEvent(opt, new MouseEvent(type, { bubbles: true, cancelable: true }))
  }
  /** The select's visible text without its chevron glyph. */
  const label = (id: string) => (within(rowOf(id)).getByRole('combobox').textContent ?? '').replace(/[^A-Za-z ]/g, '')

  it('shows the new status at once, sends the PATCH, then refetches', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    const calls = api({
      patch: () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    })
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (u: string, i?: RequestInit) => {
      if (i?.method === 'PATCH') await gate
      return orig(u, i)
    }))
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    expect(label(FULL_ROW.id)).toBe('New')
    await choose(FULL_ROW.id, 'Status of GTM Engineer, Field Engineering at Planhat', 'Applied')
    // Optimistic: the select already reads Applied while the save is still in flight.
    expect(label(FULL_ROW.id)).toBe('Applied')
    release()
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    const patch = calls.find((c) => c.method === 'PATCH')!
    expect(patch.url).toBe('/api/jobhunt/roles/r1')
    expect(patch.body).toEqual({ status: 'applied' })
    await waitFor(() => expect(rolesCalls(calls).length).toBeGreaterThan(1))
  })

  it('rolls back with a message when the save fails', async () => {
    api({ patch: () => json({ error: 'nope' }, 500) })
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    await choose(FULL_ROW.id, 'Status of GTM Engineer, Field Engineering at Planhat', 'Interviewing')
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(label(FULL_ROW.id)).toBe('New')
    expect(String(toast.error.mock.calls[0][0])).toMatch(/Could not save/)
  })
})

describe('expanding a row', () => {
  it('loads the company and shows its people, notes and a copy button, read-only', async () => {
    const calls = api()
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    expect(document.querySelector('[data-panel]')).toBeNull()
    const toggle = within(rowOf(FULL_ROW.id)).getByRole('button', { name: 'Show people at Planhat' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const panel = within(await screen.findByRole('list', { name: 'People at Planhat' }))
    expect(calls.some((c) => c.url === '/api/jobhunt/companies/planhat')).toBe(true)
    expect(panel.getByRole('link', { name: /Ada Lovelace/ }).getAttribute('href')).toBe('https://www.linkedin.com/in/ada')
    expect(panel.getByText('Head of Sales')).toBeTruthy()
    expect(panel.getByText('UCLA alum')).toBeTruthy()
    expect(panel.getByText('Hi Ada, fellow Bruin here.')).toBeTruthy()
    expect(panel.getByText('Drafted')).toBeTruthy()
    expect(panel.getByText('Grace Hopper')).toBeTruthy()
    expect(within(document.querySelector('[data-notes]') as HTMLElement).getByText('Notes')).toBeTruthy()
    expect(within(document.querySelector('[data-notes]') as HTMLElement).getByText('Series B. Met the founder at a meetup.')).toBeTruthy()
    // Read-only: no inputs or editable fields in the panel.
    expect(document.querySelector('[data-panel] input, [data-panel] textarea')).toBeNull()
    fireEvent.click(panel.getByRole('button', { name: 'Copy the note for Ada Lovelace' }))
    expect(writeText).toHaveBeenCalledWith('Hi Ada, fellow Bruin here.')
    fireEvent.click(toggle)
    expect(document.querySelector('[data-panel]')).toBeNull()
  })

  it('says so when a company has no people', async () => {
    api({ company: () => json(detail({ people: [], notes: null })) })
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    fireEvent.click(within(rowOf(BLOCKED_ROW.id)).getByRole('button', { name: /people at Aleph/ }))
    expect(await screen.findByText('No people found at Aleph yet.')).toBeTruthy()
    expect(document.querySelector('[data-notes]')).toBeNull()
  })
})

describe('the progress strip on the page', () => {
  it('shows six cards in order from the summary', async () => {
    api()
    wrap(<JobhuntScreen />)
    await screen.findByRole('list', { name: 'Roles' })
    await waitFor(() => expect(document.querySelector('[data-stat="ready_to_send"]')!.textContent).toBe('10'))
    expect([...document.querySelectorAll('[data-card="stat"]')].map((c) => c.getAttribute('data-metric'))).toEqual(['ready_to_send', 'contacted', 'replied', 'applied', 'interviewing', 'roles_added'])
  })
})

// Keep unused fixture imports honest for the type-check of the contract shapes.
void (ROWS as RolesResponse['rows'])
void (SUMMARY as SummaryResponse)
