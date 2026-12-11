// @vitest-environment jsdom
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { SWRConfig } from 'swr'

const nav = vi.hoisted(() => ({ search: 'tier=tier2', replace: vi.fn() }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/jobhunt',
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}))
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

import { JobhuntScreen } from '@/components/jobhunt/JobhuntScreen'
import { WAKING_TEXT } from '@/components/jobhunt/waking'
import { FULL_ROW, SUMMARY, detail, rolesResponse } from './ui-fixtures'

const wrap = (ui: ReactNode) => render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{ui}</SWRConfig>)
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const waking = () => json({ error: 'jobhunt_waking', retryAfterSeconds: 10 }, 503)

type Call = { url: string; method: string }
/** The four routes; `plan(kind, n)` says what the nth request of that kind answers (n counts from 1). */
function api(plan: Partial<Record<'roles' | 'summary' | 'company' | 'patch', (n: number) => Response>>) {
  const calls: Call[] = []
  const count = { roles: 0, summary: 0, company: 0, patch: 0 }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      calls.push({ url, method })
      const kind = method === 'PATCH' ? 'patch' : url.startsWith('/api/jobhunt/summary') ? 'summary' : url.startsWith('/api/jobhunt/companies/') ? 'company' : 'roles'
      count[kind] += 1
      const fallback = { roles: () => json(rolesResponse()), summary: () => json(SUMMARY), company: () => json(detail()), patch: () => json({ ok: true }) }[kind]
      return (plan[kind] ?? fallback)(count[kind])
    })
  )
  return { calls, count }
}

/** Let pending promises settle, then move the clock. */
const tick = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  nav.search = 'tier=tier2'
  nav.replace.mockClear()
  toast.error.mockClear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const stat = (m: string) => document.querySelector(`[data-stat="${m}"]`)?.textContent
const rolesList = () => screen.queryByRole('list', { name: 'Roles' })

describe('a waking database on the page', () => {
  it('shows a calm inline state in place of the table and in the progress cards', async () => {
    api({ roles: () => waking(), summary: () => waking() })
    wrap(<JobhuntScreen />)
    await tick()
    expect(screen.getAllByText(WAKING_TEXT).length).toBeGreaterThanOrEqual(2)
    expect(screen.queryByText('Job hunt data is not connected')).toBeNull()
    expect(screen.queryByText(/could not load/)).toBeNull()
    expect(rolesList()).toBeNull()
    expect(document.querySelector('[data-skeleton]')).toBeNull()
    // The same six cards, same slots, dash and "Waking up".
    const cards = [...document.querySelectorAll('[data-card="stat"]')]
    expect(cards).toHaveLength(6)
    expect(cards.map((c) => c.children.length)).toEqual([4, 4, 4, 4, 4, 4])
    expect(cards.every((c) => c.querySelector('[data-detail]')!.textContent === 'Waking up')).toBe(true)
    expect(stat('ready_to_send')).toBe('–')
    // Filters stay usable.
    expect(document.querySelector('[data-chip="tier:tier2"]')!.getAttribute('aria-pressed')).toBe('true')
  })

  it('asks again every 10 seconds and renders normally on the 4th try, with the filters unchanged', async () => {
    const { calls, count } = api({ roles: (n) => (n < 4 ? waking() : json(rolesResponse())), summary: (n) => (n < 4 ? waking() : json(SUMMARY)) })
    wrap(<JobhuntScreen />)
    await tick()
    expect([count.roles, count.summary]).toEqual([1, 1])
    await tick(9_000)
    expect(count.roles).toBe(1)
    await tick(1_000)
    expect([count.roles, count.summary]).toEqual([2, 2])
    await tick(10_000)
    expect(count.roles).toBe(3)
    expect(rolesList()).toBeNull()
    await tick(10_000)
    expect([count.roles, count.summary]).toEqual([4, 4])
    expect(rolesList()).not.toBeNull()
    expect(stat('ready_to_send')).toBe('10')
    expect(screen.queryByText(WAKING_TEXT)).toBeNull()
    // No more asking once it is back.
    await tick(60_000)
    expect(count.roles).toBe(4)
    // Same view every time: the tier filter was in every request, and the URL was never rewritten.
    const rolesUrls = calls.filter((c) => c.url.startsWith('/api/jobhunt/roles?')).map((c) => new URL(c.url, 'http://x').searchParams.get('tier'))
    expect(new Set(rolesUrls)).toEqual(new Set(['tier2']))
    expect(nav.replace).not.toHaveBeenCalled()
  })

  it('gives up after 3 minutes with the ordinary error and a Retry button, which asks again', async () => {
    let asleep = true
    const { count } = api({ roles: () => (asleep ? waking() : json(rolesResponse())), summary: () => (asleep ? waking() : json(SUMMARY)) })
    wrap(<JobhuntScreen />)
    await tick()
    await tick(170_000)
    expect(screen.queryByText(/could not load/)).toBeNull()
    expect(count.roles).toBe(18)
    await tick(10_000)
    // Attempt 19 (t = 180 s) is the last: it fails inside the window's end, so it stops here.
    expect(count.roles).toBe(19)
    expect(screen.getByText(/^Roles could not load\./)).toBeTruthy()
    expect(screen.getByText(/^Progress could not load\./)).toBeTruthy()
    expect(screen.queryByText(WAKING_TEXT)).toBeNull()
    await tick(60_000)
    expect(count.roles).toBe(19)
    expect(document.body.textContent).not.toMatch(/refresh/i)
    asleep = false
    const retry = within(document.querySelector('[data-failed]') as HTMLElement).getByRole('button', { name: 'Retry' })
    fireEvent.click(retry)
    await tick()
    expect(rolesList()).not.toBeNull()
    expect(stat('ready_to_send')).toBe('10')
  })

  it('a real failure (502) shows the message with a Retry button at once and is not retried on a timer', async () => {
    const { count } = api({ roles: () => json({ error: 'jobhunt_unavailable' }, 502), summary: () => json(SUMMARY) })
    wrap(<JobhuntScreen />)
    await tick()
    expect(screen.getByText(/^Roles could not load\./)).toBeTruthy()
    expect(screen.queryByText(WAKING_TEXT)).toBeNull()
    expect(document.body.textContent).not.toMatch(/refresh/i)
    await tick(120_000)
    expect(count.roles).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await tick()
    expect(count.roles).toBe(2)
  })

  it('"not connected" is still its own state and does not retry', async () => {
    const { count } = api({ roles: () => json({ error: 'jobhunt_not_configured' }, 503), summary: () => json({ error: 'jobhunt_not_configured' }, 503) })
    wrap(<JobhuntScreen />)
    await tick()
    expect(screen.getByText('Job hunt data is not connected')).toBeTruthy()
    await tick(60_000)
    expect(count.roles).toBe(1)
  })
})

describe('the expanded row against a waking database', () => {
  const open = async () => {
    await tick()
    fireEvent.click(within(document.querySelector(`[data-role="${FULL_ROW.id}"]`) as HTMLElement).getByRole('button', { name: /people at Planhat/ }))
    await tick()
  }

  it('shows the waking note inside the panel, retries, then shows the people', async () => {
    const { count } = api({ company: (n) => (n < 3 ? waking() : json(detail())) })
    wrap(<JobhuntScreen />)
    await open()
    const panel = document.querySelector('[data-panel]') as HTMLElement
    expect(within(panel).getByText(WAKING_TEXT)).toBeTruthy()
    expect(panel.textContent).not.toMatch(/could not load/)
    await tick(10_000)
    expect(count.company).toBe(2)
    await tick(10_000)
    expect(count.company).toBe(3)
    expect(within(panel).getByText('Ada Lovelace')).toBeTruthy()
  })

  it('gives up after 3 minutes with a Retry button', async () => {
    let asleep = true
    const { count } = api({ company: () => (asleep ? waking() : json(detail())) })
    wrap(<JobhuntScreen />)
    await open()
    await tick(180_000)
    const panel = document.querySelector('[data-panel]') as HTMLElement
    expect(within(panel).getByText(/The people at Planhat could not load\./)).toBeTruthy()
    const before = count.company
    await tick(60_000)
    expect(count.company).toBe(before)
    asleep = false
    fireEvent.click(within(panel).getByRole('button', { name: 'Retry' }))
    await tick()
    expect(within(panel).getByText('Ada Lovelace')).toBeTruthy()
  })
})

describe('a status change against a waking database', () => {
  const choose = async (option: string) => {
    await tick()
    const row = document.querySelector(`[data-role="${FULL_ROW.id}"]`) as HTMLElement
    fireEvent.click(within(row).getByRole('combobox'))
    await tick()
    const opt = screen.getByRole('option', { name: option })
    await tick(300)
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) fireEvent(opt, new MouseEvent(type, { bubbles: true, cancelable: true }))
    await tick()
    return row
  }
  const shown = (row: HTMLElement) => (within(row).getByRole('combobox').textContent ?? '').replace(/[^A-Za-z ]/g, '')
  const FIRST_ROWS = rolesResponse({ rows: [{ ...FULL_ROW, status: 'new' }], shown: 1 })

  it('keeps the change on screen while it retries, and saves on the 3rd try with no error', async () => {
    const { count } = api({ roles: () => json(FIRST_ROWS), patch: (n) => (n < 3 ? waking() : json({ ok: true })) })
    wrap(<JobhuntScreen />)
    const row = await choose('Applied')
    expect(count.patch).toBe(1)
    expect(shown(row)).toBe('Applied')
    expect((within(row).getByRole('combobox') as HTMLButtonElement).disabled).toBe(true)
    await tick(10_000)
    expect(count.patch).toBe(2)
    expect(shown(row)).toBe('Applied')
    expect(toast.error).not.toHaveBeenCalled()
    await tick(10_000)
    expect(count.patch).toBe(3)
    expect(toast.error).not.toHaveBeenCalled()
    expect((within(row).getByRole('combobox') as HTMLButtonElement).disabled).toBe(false)
  })

  it('rolls back with a message only when the 3 minutes run out', async () => {
    const { count } = api({ roles: () => json(FIRST_ROWS), patch: () => waking() })
    wrap(<JobhuntScreen />)
    const row = await choose('Interviewing')
    await tick(170_000)
    expect(toast.error).not.toHaveBeenCalled()
    expect(shown(row)).toBe('Interviewing')
    await tick(20_000)
    expect(count.patch).toBeGreaterThan(15)
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(String(toast.error.mock.calls[0][0])).toMatch(/still waking up/)
    expect(shown(row)).toBe('New')
  })

  it('a real failure still rolls back at once', async () => {
    api({ roles: () => json(FIRST_ROWS), patch: () => json({ error: 'jobhunt_unavailable' }, 502) })
    wrap(<JobhuntScreen />)
    const row = await choose('Applied')
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(String(toast.error.mock.calls[0][0])).toMatch(/Could not save/)
    expect(shown(row)).toBe('New')
  })
})
