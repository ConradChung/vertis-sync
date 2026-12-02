'use client'

import { SnakeTimeline, type SnakeStep } from '@/components/ui/snake-timeline'

/**
 * `/design/snake`: the snake timeline from fixtures at 3, 5, 8 and 12 steps
 * (no fetches, no writes). Owner-gated by the middleware like every page.
 */

const NAMES = ['Imported', 'Combined', 'Filtered', 'Validated', 'Enriched', 'Campaign', 'Review', 'Push', 'Launch', 'First replies', 'Day-10 check-in', 'Decision']
const META = ['1,126 rows', '3 lists', '812 kept', '640 valid', 'Nov 24', 'Kaspen UK', '48 leads', 'Dec 1', 'Dec 2', '6 replies', 'Dec 12', 'Dec 28']

function fixture(n: number, current: number, odd?: Partial<Record<number, SnakeStep['state']>>): SnakeStep[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `s${i}`,
    title: NAMES[i % NAMES.length],
    meta: META[i % META.length],
    state: odd?.[i] ?? (i < current ? 'done' : i === current ? 'current' : 'upcoming'),
    onSelect: () => {},
  }))
}

const CASES: { n: number; label: string; steps: SnakeStep[] }[] = [
  { n: 3, label: '3 steps', steps: fixture(3, 1) },
  { n: 5, label: '5 steps', steps: fixture(5, 3) },
  { n: 8, label: '8 steps', steps: fixture(8, 5, { 2: 'skipped' }) },
  { n: 12, label: '12 steps', steps: fixture(12, 8, { 3: 'skipped', 10: 'failed' }) },
]

export default function SnakeDesignPage() {
  return (
    <main className="mx-auto flex max-w-[1100px] flex-col gap-3 p-4 sm:p-6">
      <h1 className="text-base font-semibold text-fg">Snake timeline</h1>
      {CASES.map((c) => (
        <section key={c.n} aria-label={c.label} className="glass flex flex-col gap-3 rounded-2xl p-4">
          <h2 className="text-[12px] font-medium text-fg-46">{c.label}</h2>
          <SnakeTimeline label={c.label} steps={c.steps} />
        </section>
      ))}
    </main>
  )
}
