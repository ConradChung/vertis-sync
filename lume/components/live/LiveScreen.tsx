'use client'

import { Gauge, Lock, Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ACCENT_VAR, LiveDefs, RingView } from '@/components/live/RingView'
import { Dot } from '@/components/ui/marks'
import { useLive } from '@/hooks/useLive'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { activeArcs, bridgeActive, recentArrivals } from '@/lib/live/activity'
import { dropLabel } from '@/lib/live/build'
import { countdown, nextRun } from '@/lib/live/cron'
import { buildFeed } from '@/lib/live/feed'
import { bridgeGeometry, CANVAS, PHONE_CANVAS, RING_LAYOUT } from '@/lib/live/layout'
import { bridgeCount, lastThrough, ringState, windowMs, type ReplayWindow } from '@/lib/live/replay'
import type { LivePayload, LiveRing, RingId } from '@/lib/live/types'
import { cn } from '@/lib/utils'

const TZ = 'America/Los_Angeles'
const clock = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ })
const stamp = (t: number) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: TZ })
function ago(t: number, now: number) {
  const m = Math.max(0, Math.round((now - t) / 60_000))
  if (m < 1) return 'just now'
  if (m < 60) return m + ' min ago'
  const h = Math.round(m / 60)
  return h < 48 ? h + ' h ago' : Math.round(h / 24) + ' d ago'
}

/** Seconds a replay takes to play its whole window. */
const REPLAY_SECONDS = 40
/** A pulse that fired this recently (wall clock) is still making its lap. */
const LAP_MS = 3200

type Sel = { ring: RingId; node: string } | null

export function LiveScreen({ initial }: { initial?: LivePayload }) {
  const live = useLive()
  const data = live.data ?? initial
  const phone = useMediaQuery('(max-width: 639.98px)')
  // The docked panel is always there on a wide window; on a narrower one it opens only when a node is chosen, so the canvas keeps the width.
  const wide = useMediaQuery('(min-width: 1400px)')

  const [mode, setMode] = useState<'live' | 'replay'>('live')
  const [win, setWin] = useState<ReplayWindow>('7d')
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [anchor, setAnchor] = useState(0)
  const [wall, setWall] = useState(() => Date.now())
  const [sel, setSel] = useState<Sel>(null)
  const [tab, setTab] = useState<RingId>('pipeline')
  const [hover, setHover] = useState<string | null>(null)
  const [laps, setLaps] = useState<{ key: string; ring: RingId; until: number }[]>([])

  // The wall clock ticks once a second: it drives "now" in live mode and the countdowns.
  useEffect(() => {
    const id = setInterval(() => setWall(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  // Replay advances 10 times a second.
  useEffect(() => {
    if (mode !== 'replay' || !playing) return
    const id = setInterval(() => {
      setProgress((p) => {
        const next = p + 100 / (REPLAY_SECONDS * 1000)
        if (next >= 1) {
          setPlaying(false)
          return 1
        }
        return next
      })
    }, 100)
    return () => clearInterval(id)
  }, [mode, playing])

  const span = windowMs(win)
  const t = mode === 'live' ? wall : anchor - span + progress * span
  // How much data time is one second of replay: the unit for "just arrived" and "just crossed".
  const second = mode === 'replay' ? span / REPLAY_SECONDS : 1000

  const states = useMemo(() => {
    if (!data) return null
    return Object.fromEntries(data.rings.map((r) => [r.id, ringState(r, t)])) as Record<RingId, ReturnType<typeof ringState>>
  }, [data, t])

  // One pulse per scheduled run, as time passes it. In replay a ring makes one lap at a time.
  const lastT = useRef<number | null>(null)
  const busyUntil = useRef<Partial<Record<RingId, number>>>({})
  useEffect(() => {
    if (!data) return
    const prev = lastT.current
    lastT.current = t
    if (prev === null || t <= prev || t - prev > 2 * 3_600_000) return
    const now = Date.now()
    const fresh: { key: string; ring: RingId; until: number }[] = []
    for (const r of data.rings) {
      for (const p of r.pulses) {
        if (p <= prev || p > t) continue
        if (mode === 'replay' && now < (busyUntil.current[r.id] ?? 0)) break
        busyUntil.current[r.id] = now + LAP_MS
        fresh.push({ key: r.id + ':' + p, ring: r.id, until: now + LAP_MS })
        if (mode === 'replay') break
      }
    }
    if (fresh.length) setLaps((l) => [...l.filter((x) => x.until > now), ...fresh])
  }, [t, data, mode, span])
  useEffect(() => {
    if (!laps.length) return
    const id = setTimeout(() => setLaps((l) => l.filter((x) => x.until > Date.now())), LAP_MS)
    return () => clearTimeout(id)
  }, [laps])

  if (!data || !states) {
    return <p className="text-[13px] text-fg-46">{live.error ? 'The picture could not load. It retries every 20 seconds.' : 'Loading…'}</p>
  }

  const select = (ring: RingId, node: string) => setSel((s) => (s && s.ring === ring && s.node === node ? null : { ring, node }))
  const startReplay = () => {
    setAnchor(data.now)
    setProgress(0)
    setMode('replay')
    setPlaying(true)
    lastT.current = null
  }
  const goLive = () => {
    setMode('live')
    setPlaying(false)
    lastT.current = null
  }
  const lapsOf = (id: RingId) => laps.filter((l) => l.ring === id).map((l) => l.key)
  const countdownOf = (r: LiveRing) => {
    const next = r.jobs.map((j) => nextRun(j.schedule, t)).filter((x): x is number => x !== null)
    return next.length ? 'next run ' + countdown(Math.min(...next), t) : 'no schedule'
  }
  const ringBy = (id: RingId) => data.rings.find((r) => r.id === id)!
  const ringProps = (r: LiveRing) => ({
    ring: r,
    state: states[r.id],
    caps: data.caps,
    laps: lapsOf(r.id),
    countdown: countdownOf(r),
    arcs: activeArcs(r, t, mode === 'replay' ? span / 8 : 24 * 3_600_000),
    blooms: recentArrivals(r.items, t, 2 * second),
    pilot: r.id === 'pipeline' ? data.pilot : undefined,
    center: r.id === 'pipeline',
  })

  const bridges = data.bridges.filter((b) => b.from.ring !== b.to.ring)
  const hoveredBridge = hover ? bridges.find((b) => b.id === hover) : null
  const crossWindow = 3 * second

  const controlsEl = (
    <Controls
        column={!phone}
        mode={mode}
        win={win}
        playing={playing}
        progress={progress}
        t={t}
        now={data.now}
        wall={wall}
        updated={live.data ? data.now : 0}
        onWin={(w) => {
          setWin(w)
          if (mode === 'replay') {
            setProgress(0)
            setAnchor(data.now)
            setPlaying(true)
            lastT.current = null
          }
        }}
        onReplay={startReplay}
        onLive={goLive}
        onPlay={() => {
          if (progress >= 1) setProgress(0)
          setPlaying((p) => !p)
          lastT.current = null
        }}
        onScrub={(p) => {
          setProgress(p)
          lastT.current = null
        }}
      />
  )

  return (
    <div className="flex h-[calc(100dvh-106px)] min-h-[520px] flex-col gap-3 max-sm:h-auto max-sm:min-h-0" data-live>
      {phone && controlsEl}

      {phone ? (
        <div className="flex flex-col gap-3">
          <div role="tablist" aria-label="Loops" className="-mx-1 flex gap-1 overflow-x-auto [scrollbar-width:none]">
            {data.rings.map((r) => (
              <button
                key={r.id}
                type="button"
                role="tab"
                aria-selected={tab === r.id}
                onClick={() => setTab(r.id)}
                className={cn('flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] whitespace-nowrap outline-none', tab === r.id ? 'bg-secondary font-medium text-fg' : 'text-fg-46')}
              >
                <span aria-hidden className="size-1.5 rounded-full" style={{ background: ACCENT_VAR[r.accent] }} />
                {r.label.replace(' loop', '').replace('Kaspen pipeline', 'Pipeline').replace('Outbound email', 'Outbound')}
              </button>
            ))}
          </div>
          <svg viewBox={'0 0 ' + PHONE_CANVAS.w + ' ' + PHONE_CANVAS.h} className="w-full" role="img" aria-label={ringBy(tab).label + ' as a loop'}>
            <LiveDefs />
            <RingView {...ringProps(ringBy(tab))} cx={PHONE_CANVAS.cx} cy={PHONE_CANVAS.cy} r={PHONE_CANVAS.r} a0={0} selected={sel && sel.ring === tab ? sel.node : null} onSelect={(n) => select(tab, n)} />
          </svg>
          {sel && sel.ring === tab && <NodePanel data={data} sel={sel} t={t} onClose={() => setSel(null)} />}
          <Feed data={data} t={t} />
        </div>
      ) : (
        <>
          <div className="flex min-h-0 flex-1 gap-3">
            <div className="glass relative min-w-0 flex-1 rounded-2xl">
              <div className="absolute top-3 left-3 z-10 w-[236px]">{controlsEl}</div>
              <svg viewBox={'0 0 ' + CANVAS.w + ' ' + CANVAS.h} className="h-full w-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Six pipelines as loops, with the bridges between them">
                <LiveDefs />
                {bridges.map((b) => {
                  const g = bridgeGeometry(b)
                  const accent = ACCENT_VAR[ringBy(b.from.ring).accent]
                  const active = hover === b.id || bridgeActive(b, t, crossWindow)
                  return (
                    <g key={b.id} data-bridge={b.id} data-active={active ? '1' : undefined} onPointerEnter={() => setHover(b.id)} onPointerLeave={() => setHover(null)}>
                      <path d={g.d} fill="none" stroke={active ? accent : 'var(--live-ring)'} strokeWidth={1.5} strokeLinecap="round" />
                      <path d={g.head} fill={active ? accent : 'var(--live-ring)'} />
                      <path d={g.d} fill="none" stroke="transparent" strokeWidth={14} />
                    </g>
                  )
                })}
                {data.rings.map((r) => {
                  const l = RING_LAYOUT[r.id]
                  return <RingView key={r.id} {...ringProps(r)} cx={l.cx} cy={l.cy} r={l.r} a0={l.a0} selected={sel && sel.ring === r.id ? sel.node : null} onSelect={(n) => select(r.id, n)} />
                })}
                {hoveredBridge &&
                  (() => {
                    const g = bridgeGeometry(hoveredBridge)
                    const m = g.pts[1]
                    const mid = { x: (g.pts[0].x + g.pts[3].x) / 2 * 0.5 + m.x * 0.25 + g.pts[2].x * 0.25, y: (g.pts[0].y + g.pts[3].y) / 2 * 0.5 + m.y * 0.25 + g.pts[2].y * 0.25 }
                    const n = bridgeCount(hoveredBridge, t - span, t)
                    const text = n + (n === 1 ? ' item' : ' items') + ' in ' + (win === '24h' ? '24 h' : '7 d')
                    return (
                      <g pointerEvents="none">
                        <rect x={mid.x - 70} y={mid.y - 24} width={140} height={38} rx={6} fill="oklch(0.1448 0 0)" stroke="var(--live-ring)" />
                        <text x={mid.x} y={mid.y - 8} textAnchor="middle" fontSize={12} fill="var(--fg)">
                          {text}
                        </text>
                        <text x={mid.x} y={mid.y + 6} textAnchor="middle" fontSize={10.5} fill="var(--fg-46)">
                          {hoveredBridge.label.length > 28 ? hoveredBridge.label.slice(0, 27) + '…' : hoveredBridge.label}
                        </text>
                      </g>
                    )
                  })()}
              </svg>
            </div>
            {(wide || sel) && (
              <aside aria-label="Node detail" className="glass w-[300px] shrink-0 overflow-y-auto rounded-2xl p-4">
                {sel ? <NodePanel data={data} sel={sel} t={t} onClose={() => setSel(null)} bare /> : <Legend />}
              </aside>
            )}
          </div>
          <Feed data={data} t={t} />
        </>
      )}
    </div>
  )
}

function Controls({ column, mode, win, playing, progress, t, now, wall, updated, onWin, onReplay, onLive, onPlay, onScrub }: {
  /** Stacked in a corner of the canvas (desktop) instead of one wrapping row. */
  column?: boolean
  mode: 'live' | 'replay'
  win: ReplayWindow
  playing: boolean
  progress: number
  t: number
  now: number
  wall: number
  updated: number
  onWin: (w: ReplayWindow) => void
  onReplay: () => void
  onLive: () => void
  onPlay: () => void
  onScrub: (p: number) => void
}) {
  const seg = (on: boolean) => cn('h-7 rounded-full px-3 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring', on ? 'bg-surface-3 font-medium text-fg' : 'text-fg-46 hover:text-fg')
  return (
    <div className={cn(column ? 'flex flex-col items-start gap-2' : 'flex flex-wrap items-center gap-x-3 gap-y-2')} role="group" aria-label="Live or replay">
      <div className="flex items-center gap-2">
      <div className="flex items-center gap-0.5 rounded-full border border-border bg-background p-0.5">
        <button type="button" aria-pressed={mode === 'live'} onClick={onLive} className={seg(mode === 'live')}>
          Live
        </button>
        <button type="button" aria-pressed={mode === 'replay'} onClick={mode === 'replay' ? onPlay : onReplay} className={seg(mode === 'replay')}>
          Replay
        </button>
      </div>
      <div className="flex items-center gap-0.5 rounded-full border border-border bg-background p-0.5" role="group" aria-label="Window">
        {(['24h', '7d'] as const).map((w) => (
          <button key={w} type="button" aria-pressed={win === w} onClick={() => onWin(w)} className={seg(win === w)}>
            {w === '24h' ? '24 h' : '7 d'}
          </button>
        ))}
      </div>
      </div>
      {mode === 'replay' ? (
        <>
          <span className="flex w-full items-center gap-2">
          <button type="button" onClick={onPlay} aria-label={playing ? 'Pause replay' : 'Play replay'} className="grid size-7 place-items-center rounded-lg border border-border text-fg-70 outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring">
            {playing ? <Pause className="size-3.5" strokeWidth={1.75} /> : <Play className="size-3.5" strokeWidth={1.75} />}
          </button>
          <input type="range" min={0} max={1000} value={Math.round(progress * 1000)} onChange={(e) => onScrub(Number(e.target.value) / 1000)} aria-label="Replay position" className="h-1 min-w-24 flex-1 accent-[var(--chart-point)]" />
          </span>
          <span className="text-[12px] text-fg-46 tabular-nums">Replay · {stamp(t)}</span>
        </>
      ) : (
        <span className="flex items-center gap-1.5 text-[12px] text-fg-46">
          <Dot tone="green" /> Live · {updated ? 'updated ' + ago(updated, wall) : 'loading'}
        </span>
      )}
      {mode === 'replay' && (
        <span className="text-[12px] text-fg-46">
          {win === '24h' ? 'Last 24 hours' : 'Last 7 days'} in {REPLAY_SECONDS}s · now is {clock(now)}
        </span>
      )}
    </div>
  )
}

function Legend() {
  return (
    <div className="flex flex-col gap-3 text-[13px] text-fg-70">
      <p className="text-[12px] font-medium text-fg-46">How to read this</p>
      <p>Six loops, one ring each. Every dot is a real record at its current step; it moves along the ring when Lume moves it on, and the arc it just travelled lights up in the loop&apos;s colour.</p>
      <p>A lime pulse is one scheduled run making a lap. The number inside a node is what is there now; a minus is what dropped out here (hover for why).</p>
      <p className="flex items-center gap-2">
        <Lock className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden /> A person has to act here.
      </p>
      <p className="flex items-center gap-2">
        <Gauge className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden /> A spend cap applies; hover for spent of cap.
      </p>
      <p>Click a node for what is there and why the step exists. Hover a bridge for how many items crossed it.</p>
    </div>
  )
}

function NodePanel({ data, sel, t, onClose, bare }: { data: LivePayload; sel: { ring: RingId; node: string }; t: number; onClose: () => void; bare?: boolean }) {
  const ring = data.rings.find((r) => r.id === sel.ring)!
  const def = ring.nodes.find((n) => n.id === sel.node)!
  const state = ringState(ring, t)[sel.node]
  const through = lastThrough(ring, sel.node, t, 8)
  const cap = def.cap ? data.caps[def.cap] : undefined
  const nameOf = (id: string | null) => (id ? ring.nodes.find((n) => n.id === id)?.label ?? id : null)
  const noData = ring.empty.includes(sel.node)
  return (
    <section aria-label={def.label} className={cn('flex flex-col gap-3', !bare && 'glass rounded-2xl p-4')}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[12px] text-fg-46">
            <span aria-hidden className="size-1.5 rounded-full" style={{ background: ACCENT_VAR[ring.accent] }} />
            {ring.label}
          </p>
          <h2 className="text-[15px] font-medium text-fg">{def.label}</h2>
        </div>
        <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-[12px] text-fg-46 outline-none hover:bg-secondary hover:text-fg focus-visible:ring-2 focus-visible:ring-ring">
          Close
        </button>
      </header>
      <p className="text-[13px] leading-[1.5] text-fg-70">{def.why}</p>
      {(def.gate || cap) && (
        <ul className="flex flex-col gap-1 text-[12px] text-fg-46">
          {def.gate && (
            <li className="flex items-center gap-1.5">
              <Lock className="size-3.5" strokeWidth={1.75} aria-hidden /> Waits for a person: {def.gate}
            </li>
          )}
          {cap && cap.cap > 0 && (
            <li className="flex items-center gap-1.5 tabular-nums">
              <Gauge className="size-3.5" strokeWidth={1.75} aria-hidden /> {cap.label}: ${cap.spent.toFixed(2)} of ${cap.cap.toFixed(2)}
            </li>
          )}
        </ul>
      )}
      <div className="flex items-baseline gap-4 text-[12px] text-fg-46">
        <span>
          <span className="text-[20px] font-semibold tracking-tight text-fg tabular-nums">{state.count}</span> here now
        </span>
        {state.dropped > 0 && (
          <span className="tabular-nums">
            −{state.dropped} dropped{state.topReason ? ' · ' + state.topReason : ''}
          </span>
        )}
      </div>
      {noData && <p className="text-[12px] text-fg-46">No records reach this step yet: nothing has been recorded for it in the last 7 days.</p>}
      {state.here.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-[12px] font-medium text-fg-46">Here now</p>
          <ul className="flex flex-col">
            {state.here.slice(0, 6).map((p) => (
              <li key={p.item.id} className="flex h-7 items-center justify-between gap-3 text-[13px]">
                <span className="truncate text-fg" title={p.item.label}>
                  {p.item.label}
                </span>
                <span className="shrink-0 text-[12px] text-fg-46 tabular-nums">{ago(p.at, t)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {through.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-[12px] font-medium text-fg-46">Last through</p>
          <ul className="flex flex-col">
            {through.map((x) => (
              <li key={x.item.id} className="flex min-h-9 flex-col justify-center border-t border-border py-1 first:border-t-0">
                <span className="flex items-center justify-between gap-3 text-[13px]">
                  <span className="truncate text-fg" title={x.item.label}>
                    {x.item.label}
                  </span>
                  <span className="shrink-0 text-[12px] text-fg-46 tabular-nums">{ago(x.at, t)}</span>
                </span>
                <span className="truncate text-[12px] text-fg-46">{x.drop ? 'Dropped: ' + dropLabel(x.drop) : x.next ? 'Moved on to ' + nameOf(x.next) : 'Still here'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function Feed({ data, t }: { data: LivePayload; t: number }) {
  const lines = buildFeed(data, t, 60)
  const color = Object.fromEntries(data.rings.map((r) => [r.id, ACCENT_VAR[r.accent]]))
  return (
    <section aria-label="Live feed" className="glass h-[88px] shrink-0 overflow-y-auto rounded-2xl px-4 py-1.5 max-sm:h-48">
      {lines.length === 0 ? (
        <p className="py-2 text-[12px] text-fg-46">Nothing yet in this window.</p>
      ) : (
        <ul className="flex flex-col">
          {lines.map((l) => (
            <li key={l.key} data-feed-line className="flex h-6 items-center gap-3 text-[12px]">
              <span className="w-28 shrink-0 text-fg-46 tabular-nums max-sm:w-[70px]" title={stamp(l.at)}>
                {stamp(l.at).replace(/, \d{4}/, '')}
              </span>
              <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: color[l.ring] }} />
              {l.step && <span className="w-40 shrink-0 truncate text-fg-70 max-sm:w-[92px]">{l.step}</span>}
              <span className={cn('truncate', l.step ? 'text-fg' : 'text-fg-46')} title={l.text}>
                {l.text}
              </span>
              {l.count > 1 && l.step && <span className="shrink-0 text-fg-46 tabular-nums">×{l.count}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
