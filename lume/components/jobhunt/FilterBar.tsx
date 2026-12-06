'use client'

import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import {
  FIT_OPTIONS,
  PEOPLE_OPTIONS,
  SECTION_OPTIONS,
  SIZE_OPTIONS,
  STATUS_OPTIONS,
  TIER_OPTIONS,
  type ChipOption,
} from '@/components/jobhunt/filters'
import type { RoleCounts, RoleFilters } from '@/lib/jobhunt/contract'
import { cn } from '@/lib/utils'

type Group = Exclude<keyof RoleFilters, 'q'>

function Chips<K extends string>({
  label,
  group,
  options,
  value,
  counts,
  onPick,
}: {
  label: string
  group: Group
  options: ChipOption<K>[]
  value: string
  counts: Record<string, number> | undefined
  onPick: (group: Group, key: K) => void
}) {
  return (
    <div role="group" aria-label={label} data-group={group} className="flex shrink-0 items-center gap-1 text-[13px] whitespace-nowrap">
      {options.map((o) => {
        const n = counts?.[o.key]
        const on = value === o.key
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={on}
            data-chip={`${group}:${o.key}`}
            data-empty={n === 0 ? '1' : undefined}
            onClick={() => onPick(group, o.key)}
            className={cn(
              'h-7 rounded-full px-2.5 outline-none transition-colors hover:text-fg focus-visible:ring-2 focus-visible:ring-ring',
              on ? 'bg-secondary font-medium text-fg' : n === 0 ? 'text-fg-24' : 'text-fg-46'
            )}
          >
            {o.label}
            {n !== undefined && <span className={cn('ml-1.5 text-[12px] tabular-nums', n === 0 ? 'text-fg-24' : 'text-fg-46')}>{n}</span>}
          </button>
        )
      })}
    </div>
  )
}

/**
 * The filter toolbar, as Signals' chips: search, tier, fit, people, section on
 * the first row; status and size on the second with "N shown · M total" at the
 * right. Every chip shows its count (dimmed at zero, still clickable). On a
 * phone each row scrolls sideways.
 */
export function FilterBar({
  filters,
  counts,
  shown,
  total,
  onChange,
}: {
  filters: RoleFilters
  counts: RoleCounts | undefined
  shown: number | undefined
  total: number | undefined
  onChange: (next: Partial<RoleFilters>) => void
}) {
  const [typed, setTyped] = useState(filters.q)
  // A new URL (back button, sidebar link) replaces the field.
  useEffect(() => setTyped(filters.q), [filters.q])
  useEffect(() => {
    if (typed.trim() === filters.q) return
    const t = setTimeout(() => onChange({ q: typed.trim() }), 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed])

  const pick = (group: Group, key: string) => onChange({ [group]: key } as Partial<RoleFilters>)
  // Desktop: one wrapping flow in the contract's order (it takes two rows when the width allows, three beside the sidebar).
  // Phone: two rows that scroll sideways.
  const scrollRow = 'flex items-center gap-x-4 max-sm:overflow-x-auto max-sm:[scrollbar-width:none]'
  return (
    <div className="flex flex-col gap-3 sm:contents">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-2">
        <div className={cn(scrollRow, 'sm:contents')}>
          <label className="relative block shrink-0 max-sm:w-52">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-46" strokeWidth={1.75} aria-hidden />
            <input
              type="search"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Company, role, location or person"
              aria-label="Search"
              className="h-8 w-full rounded-lg bg-secondary pr-3 pl-9 text-[13px] text-fg outline-none placeholder:text-fg-46 focus-visible:ring-2 focus-visible:ring-ring sm:w-64"
            />
          </label>
          <Chips label="Tier" group="tier" options={TIER_OPTIONS} value={filters.tier} counts={counts?.tier} onPick={pick} />
          <Chips label="Fit" group="fit" options={FIT_OPTIONS} value={filters.fit} counts={counts?.fit} onPick={pick} />
          <Chips label="People" group="people" options={PEOPLE_OPTIONS} value={filters.people} counts={counts?.people} onPick={pick} />
          <Chips label="Section" group="section" options={SECTION_OPTIONS} value={filters.section} counts={counts?.section} onPick={pick} />
        </div>
        <div className={cn(scrollRow, 'sm:contents')}>
          <Chips label="Status" group="status" options={STATUS_OPTIONS} value={filters.status} counts={counts?.status} onPick={pick} />
          <Chips label="Size" group="size" options={SIZE_OPTIONS} value={filters.size} counts={counts?.size} onPick={pick} />
          <span data-tally className="shrink-0 text-[13px] text-fg-46 tabular-nums sm:ml-auto">
            {shown === undefined || total === undefined ? ' ' : `${shown.toLocaleString('en-US')} shown · ${total.toLocaleString('en-US')} companies`}
          </span>
        </div>
      </div>
    </div>
  )
}
