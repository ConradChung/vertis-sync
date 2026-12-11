'use client'

import { useState, type ReactNode } from 'react'
import useSWR from 'swr'
import { ArrowUpRight, ChevronRight, Copy, Globe } from 'lucide-react'
import { toast } from 'sonner'
import { Dot, StageGlyph, type Tone } from '@/components/ui/marks'
import { SimpleSelect } from '@/components/ui/simple-select'
import { Skeleton } from '@/components/ui/skeleton'
import { isHttp, postedLabel } from '@/components/jobhunt/format'
import { LoadFailed, WakingNote, isWaking, useWakingRetry } from '@/components/jobhunt/waking'
import { fetchJson } from '@/hooks/fetcher'
import { ROLE_STATUSES, ROLE_STATUS_LABEL, type CompanyDetail, type JobTier, type PersonRow, type RoleRow, type RoleStatus, type StatusKey } from '@/lib/jobhunt/contract'
import { cn } from '@/lib/utils'

/** Column tracks shared by the header and every row (xl and up; below that a row is a compact card). Whole literal so Tailwind sees it. */
const GRID = 'xl:grid-cols-[1.25rem_minmax(11rem,1.3fr)_minmax(0,2fr)_minmax(9.5rem,1.1fr)_9rem_4rem_2rem_minmax(0,1fr)_minmax(0,1fr)_3rem]'

const HEADS: { label: string; align?: 'right' | 'center' }[] = [
  { label: '' },
  { label: 'Company' },
  { label: 'Role' },
  { label: 'Category' },
  { label: 'Status' },
  { label: 'Posted' },
  { label: 'Live', align: 'center' },
  { label: 'Location' },
  { label: 'Fit' },
  { label: 'People', align: 'right' },
]

/** Role statuses wear Lume's existing stage marks: not started grey dashed, in progress yellow, waiting orange, done indigo check, lost grey. */
const STATUS_STAGE: Record<RoleStatus, string> = {
  new: 'Contacted',
  reached_out: 'Conversation',
  applied: 'Meeting booked',
  interviewing: 'Pilot',
  offer: 'Won',
  rejected: 'Lost',
  not_a_fit: 'Not now',
}
const STATUS_OPTIONS = ROLE_STATUSES.map((s) => ({ value: s, label: ROLE_STATUS_LABEL[s] }))

/** Tier marks from Lume's accents: Tier 1 indigo, Tier 2 orange, Tier 3 yellow, blocked slate. */
const TIER_TONE: Record<JobTier, Tone> = { 1: 'indigo', 2: 'orange', 3: 'yellow' }

const CHIP = 'inline-flex h-5 shrink-0 items-center rounded-sm bg-secondary px-1.5 text-[12px] whitespace-nowrap text-fg-70'

const ICON_LINK = 'grid size-5 shrink-0 place-items-center rounded-sm text-fg-46 outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-ring'

function Company({ row }: { row: RoleRow }) {
  const c = row.company
  return (
    <div className="flex min-w-0 items-center gap-1.5" title={c.name}>
      <span className="min-w-0 truncate font-medium text-fg">{c.name}</span>
      {isHttp(c.website) && (
        <a href={c.website} target="_blank" rel="noopener noreferrer" aria-label={`${c.name} website`} title="Website" className={ICON_LINK}>
          <Globe className="size-3.5" strokeWidth={1.75} aria-hidden />
        </a>
      )}
      {isHttp(c.linkedin) && (
        <a href={c.linkedin} target="_blank" rel="noopener noreferrer" aria-label={`${c.name} on LinkedIn`} title="LinkedIn" className={ICON_LINK}>
          <span aria-hidden className="text-[11px] leading-none font-semibold">
            in
          </span>
        </a>
      )}
      {c.referral && <span className={CHIP}>ref</span>}
    </div>
  )
}

function RoleCell({ row }: { row: RoleRow }) {
  const { title, url, summary } = row.role
  return (
    <div className="flex min-w-0 items-baseline gap-2" title={summary ? `${title} — ${summary}` : title}>
      {isHttp(url) ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 max-w-[70%] shrink-0 items-center gap-1 text-fg hover:underline">
          <span className="truncate">{title}</span>
          <ArrowUpRight aria-hidden className="size-3.5 shrink-0 text-fg-46" strokeWidth={1.75} />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      ) : (
        <span className="min-w-0 max-w-[70%] shrink-0 truncate text-fg">{title}</span>
      )}
      {summary && <span className="min-w-0 truncate text-fg-46">{summary}</span>}
    </div>
  )
}

function Category({ row }: { row: RoleRow }) {
  const { tier, label, basis } = row.category
  const text = tier ? `T${tier} ${label}` : label
  const suffix = basis === 'title_only' ? 'title only' : basis === 'uncertain' ? '?' : null
  return (
    <div className="flex min-w-0 items-center gap-2" title={suffix ? `${text} (${basis === 'title_only' ? 'decided from the title only' : 'uncertain'})` : text}>
      <Dot tone={tier ? TIER_TONE[tier] : 'slate'} />
      <span className="min-w-0 truncate text-fg">{text}</span>
      {suffix && <span className="shrink-0 text-fg-46">{suffix}</span>}
    </div>
  )
}

function LiveMark({ live }: { live: RoleRow['live'] }) {
  const title = live === 'live' ? 'Posting is live' : live === 'not_live' ? 'Posting is not live' : 'Not checked yet'
  return (
    <span data-live={live} title={title} role="img" aria-label={title} className="grid place-items-center">
      {live === 'live' ? (
        <Dot tone="green" />
      ) : live === 'not_live' ? (
        <Dot tone="grey" />
      ) : (
        <span aria-hidden className="inline-block size-1.5 shrink-0 rounded-full border border-fg-46" />
      )}
    </span>
  )
}

function Fit({ fit }: { fit: RoleRow['fit'] }) {
  if (fit.level === 'passes' && fit.flags.length === 0) return <span className="truncate text-fg-46">passes</span>
  const flags = fit.flags.length > 0 ? fit.flags : ['flagged']
  return (
    <div className="flex min-w-0 items-center gap-1 overflow-hidden" title={flags.join(', ')}>
      {flags.map((f) => (
        <span key={f} className={cn(CHIP, 'min-w-0 truncate')}>
          {f}
        </span>
      ))}
    </div>
  )
}

/** A row's `li`: the grid line, and the inline panel under it when open. */
export function RoleItem({ row, status, filterStatus = 'any', busy, onStatus }: { row: RoleRow; status: RoleStatus; filterStatus?: StatusKey; busy?: boolean; onStatus: (row: RoleRow, next: RoleStatus) => void }) {
  const [open, setOpen] = useState(false)
  const posted = postedLabel(row.postedAt)
  return (
    <li data-role={row.id} className="flex flex-col">
      <div
        className={cn(
          'grid items-center gap-x-3 text-[13px] xl:h-11',
          'max-xl:grid-cols-[1.25rem_minmax(0,1fr)_auto] max-xl:gap-y-1.5 max-xl:py-3',
          GRID
        )}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Show'} people at ${row.company.name}`}
          onClick={() => setOpen((v) => !v)}
          className="grid size-5 place-items-center rounded-sm text-fg-46 outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-ring max-xl:col-start-1 max-xl:row-start-1"
        >
          <ChevronRight aria-hidden className={cn('size-4 transition-transform', open && 'rotate-90')} strokeWidth={1.75} />
        </button>
        <div className="min-w-0 max-xl:col-start-2 max-xl:row-start-1">
          <Company row={row} />
        </div>
        <div className="min-w-0 max-xl:col-span-2 max-xl:col-start-2 max-xl:row-start-2">
          <RoleCell row={row} />
        </div>
        {/* Below xl these six wrap into one line under the role; at xl they are columns of the grid. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 max-xl:col-span-full max-xl:row-start-3 max-xl:pl-[calc(1.25rem+1rem)] xl:contents">
          <div className="min-w-0 xl:contents">
            <Category row={row} />
          </div>
          {/* The status filter matches a company by its furthest-along role, while the row shows its primary role: say so when they differ. */}
          <div className="relative min-w-0" title={filterStatus !== 'any' && status !== filterStatus ? `This company has another role at ${ROLE_STATUS_LABEL[filterStatus]}` : undefined}>
            <StageGlyph stage={STATUS_STAGE[status]} className="pointer-events-none absolute top-1/2 left-2 z-10 -translate-y-1/2" />
            <SimpleSelect
              aria-label={`Status of ${row.role.title} at ${row.company.name}`}
              size="sm"
              className="w-[9rem] pl-7 xl:w-full"
              value={status}
              disabled={busy}
              onValueChange={(v) => {
                if (v && v !== status) onStatus(row, v as RoleStatus)
              }}
              options={STATUS_OPTIONS}
            />
          </div>
          <span className="truncate text-fg-70 tabular-nums" title={row.postedAt ?? undefined}>
            {posted ?? ''}
          </span>
          <div className="xl:justify-self-center">
            <LiveMark live={row.live} />
          </div>
          <span className="min-w-0 truncate text-fg-70 max-xl:max-w-48" title={row.location ?? undefined}>
            {row.location ?? ''}
          </span>
          <div className="min-w-0">
            <Fit fit={row.fit} />
          </div>
        </div>
        <span data-people className="text-right text-fg tabular-nums max-xl:col-start-3 max-xl:row-start-1" title={`${row.peopleCount} people found`}>
          {row.peopleCount}
          <span className="text-fg-46 xl:hidden">{row.peopleCount === 1 ? ' person' : ' people'}</span>
        </span>
      </div>
      {open && <CompanyPanel companyKey={row.company.key} name={row.company.name} />}
    </li>
  )
}

/** Header row (xl and up). */
export function TableHead() {
  return (
    <div data-heads className={cn('hidden h-8 items-center gap-x-3 border-b border-border text-[12px] text-fg-46 xl:grid', GRID)}>
      {HEADS.map((h, i) => (
        <span key={i} className={cn(h.align === 'right' && 'text-right', h.align === 'center' && 'text-center')}>
          {h.label}
        </span>
      ))}
    </div>
  )
}

/** Skeleton rows at the real row height. */
export function SkeletonRows({ count = 8 }: { count?: number }) {
  return (
    <ul aria-label="Loading roles" aria-busy className="flex flex-col divide-y divide-border">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} data-skeleton className="flex h-11 items-center gap-4">
          <Skeleton className="h-3 w-1/5" />
          <Skeleton className="h-3 w-2/5" />
          <Skeleton className="h-3 w-1/6 max-sm:hidden" />
          <Skeleton className="ml-auto h-3 w-8" />
        </li>
      ))}
    </ul>
  )
}

// ── the inline panel ────────────────────────────────────────────────────────

/** A drafted note's status as a small mark: drafted grey dashed, approved yellow, exported orange, sent indigo check. */
const NOTE_STAGE: Record<NonNullable<NonNullable<PersonRow['note']>['status']>, { stage: string; label: string }> = {
  drafted: { stage: 'Contacted', label: 'Drafted' },
  approved: { stage: 'Conversation', label: 'Approved' },
  exported: { stage: 'Meeting booked', label: 'Exported' },
  sent: { stage: 'Won', label: 'Sent' },
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast('Note copied')
  } catch {
    toast.error('Could not copy. Select the text instead.')
  }
}

function Person({ p }: { p: PersonRow }) {
  const st = p.note?.status ? NOTE_STAGE[p.note.status] : null
  return (
    <li data-person={p.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        {isHttp(p.linkedin) ? (
          <a href={p.linkedin} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-fg hover:underline">
            {p.name}
            <ArrowUpRight aria-hidden className="size-3.5 text-fg-46" strokeWidth={1.75} />
            <span className="sr-only">(LinkedIn, opens in a new tab)</span>
          </a>
        ) : (
          <span className="font-medium text-fg">{p.name}</span>
        )}
        {p.title && <span className="min-w-0 truncate text-fg-46">{p.title}</span>}
        {p.relation && <span className={CHIP}>{p.relation}</span>}
      </div>
      {p.note && (
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 whitespace-pre-wrap text-fg-70">{p.note.text}</p>
          {st && (
            <span title={`Note ${st.label.toLowerCase()}`} className="inline-flex h-5 shrink-0 items-center gap-1.5 text-[12px] text-fg-46">
              <StageGlyph stage={st.stage} />
              {st.label}
            </span>
          )}
          <button
            type="button"
            aria-label={`Copy the note for ${p.name}`}
            title="Copy note"
            onClick={() => void copy(p.note!.text)}
            className="grid size-6 shrink-0 place-items-center rounded-sm text-fg-46 outline-none hover:bg-secondary hover:text-fg focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Copy className="size-3.5" strokeWidth={1.75} aria-hidden />
          </button>
        </div>
      )}
    </li>
  )
}

/** One hairline panel under the row: the company's people and its notes. Read-only. */
function CompanyPanel({ companyKey, name }: { companyKey: string; name: string }) {
  // A waking database is asked again every 10 seconds (up to 3 minutes), never shown as a failure.
  const wake = useWakingRetry()
  const { data, error, mutate } = useSWR<CompanyDetail>(`/api/jobhunt/companies/${encodeURIComponent(companyKey)}`, fetchJson, { revalidateOnFocus: false, ...wake.options })
  let body: ReactNode
  if (error && !data && isWaking(error) && !wake.exhausted) body = <WakingNote />
  else if (error && !data)
    body = (
      <LoadFailed
        what={`The people at ${name}`}
        onRetry={() => {
          wake.reset()
          void mutate()
        }}
      />
    )
  else if (!data) body = <Skeleton className="h-3 w-1/3" />
  else
    body = (
      <>
        {data.people.length === 0 ? (
          <p className="text-fg-46">No people found at {name} yet.</p>
        ) : (
          <ul aria-label={`People at ${name}`} className="flex flex-col divide-y divide-border">
            {data.people.map((p) => (
              <Person key={p.id} p={p} />
            ))}
          </ul>
        )}
        {data.notes && (
          <div data-notes className="flex flex-col gap-1 border-t border-border pt-3">
            <h4 className="text-[12px] text-fg-46">Notes</h4>
            <p className="whitespace-pre-wrap text-fg-70">{data.notes}</p>
          </div>
        )}
      </>
    )
  return (
    <div data-panel className="mb-3 flex flex-col gap-3 rounded-lg border border-border p-4 text-[13px] max-xl:mt-0 xl:ml-9">
      {body}
    </div>
  )
}
