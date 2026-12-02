'use client'

import { Gauge, Lock } from 'lucide-react'
import { useRef } from 'react'
import { arcPath, arrowhead, nodeAngle, polar } from '@/lib/live/geometry'
import { capDots, DOT_CAP, type NodeState } from '@/lib/live/replay'
import type { Arc } from '@/lib/live/activity'
import type { Accent, LiveCap, LiveRing } from '@/lib/live/types'

export const ACCENT_VAR: Record<Accent, string> = {
  lime: 'var(--chart-point)',
  indigo: 'var(--indigo)',
  orange: 'var(--orange)',
  yellow: 'var(--yellow)',
  green: 'var(--green)',
  slate: 'var(--slate)',
}

/**
 * The soft-blur filters the glow layers use (this page only). Low radius, low
 * opacity; never applied to text. `--live-glow` scales every glow: full in dark,
 * almost nothing in light.
 */
export function LiveDefs() {
  return (
    <defs>
      <filter id="live-blur-2" x="-100%" y="-100%" width="300%" height="300%">
        <feGaussianBlur stdDeviation="2" />
      </filter>
      <filter id="live-blur-4" x="-150%" y="-150%" width="400%" height="400%">
        <feGaussianBlur stdDeviation="4" />
      </filter>
      <filter id="live-blur-8" x="-100%" y="-100%" width="300%" height="300%">
        <feGaussianBlur stdDeviation="8" />
      </filter>
    </defs>
  )
}

/** Opacity of a glow layer: scaled by the theme (`--live-glow`). */
const glow = (o: number) => ({ opacity: 'calc(var(--live-glow, 1) * ' + o + ')' })

export const NODE_RADIUS = 11
const CELL = 5.4

export interface RingViewProps {
  ring: LiveRing
  state: Record<string, NodeState>
  cx: number
  cy: number
  r: number
  /** The centre ring: a heavier stroke, a lime ambient halo, a stronger halo on its current steps. */
  center?: boolean
  selected: string | null
  onSelect: (node: string) => void
  caps: Record<string, LiveCap>
  /** Pulses currently making their lap (one key per pulse). */
  laps: string[]
  /** The countdown line under the ring's name. */
  countdown: string
  pilot?: { started: number; day10: number; day25: number }
  /** The angle of the first node, clockwise from the top. */
  a0?: number
  /** Arcs between the node items just left and the node they are at. */
  arcs?: Arc[]
  /** Keys (id:arrivedAt) of dots that just arrived: they bloom briefly. */
  blooms?: string[]
}

/** A long label breaks onto two lines at the space nearest its middle (never shortened). */
export function labelLines(label: string, max = 14): string[] {
  if (label.length <= max || !label.includes(' ')) return [label]
  const mid = label.length / 2
  let best = -1
  for (let i = 0; i < label.length; i++) if (label[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i
  return [label.slice(0, best), label.slice(best + 1)]
}

const money = (n: number) => '$' + n.toFixed(n < 10 ? 2 : 0)

export function RingView({ ring, state, cx, cy, r, center, selected, onSelect, caps, laps, countdown, pilot, a0 = 0, arcs = [], blooms = [] }: RingViewProps) {
  const n = ring.nodes.length
  const color = ACCENT_VAR[ring.accent]
  const nodeR = NODE_RADIUS
  const dim = !!ring.paused
  const lit = !dim
  const stroke = center ? 2.5 : 2
  // Each item's accumulated angle, so a move always turns the short way round (a wrap from the last node to the first goes forward).
  const angles = useRef(new Map<string, number>())

  const dots: { id: string; deg: number; k: number; hidden: boolean }[] = []
  ring.nodes.forEach((node, i) => {
    const s = state[node.id]
    const target = a0 + nodeAngle(i, n)
    const shown = new Set(capDots(s.here, DOT_CAP).shown.map((p) => p.item.id))
    s.here.forEach((p, k) => {
      const prev = angles.current.get(p.item.id)
      const deg = prev === undefined ? target : prev + ((((target - prev) % 360) + 540) % 360) - 180
      angles.current.set(p.item.id, deg)
      dots.push({ id: p.item.id, deg, k: Math.min(k, DOT_CAP - 1), hidden: !shown.has(p.item.id) })
    })
  })

  const origin = { transformOrigin: cx + 'px ' + cy + 'px' }
  const bloomIds = new Set(blooms.map((b) => b.slice(0, b.lastIndexOf(':'))))
  const bloomKey = new Map(blooms.map((b) => [b.slice(0, b.lastIndexOf(':')), b]))
  const hasItems = (id: string) => state[id].count > 0

  return (
    <g opacity={dim ? 0.55 : 1} data-ring={ring.id}>
      {/* The heart of the system: a very faint lime halo behind the centre ring. */}
      {center && lit && <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--chart-point)" strokeWidth={14} filter="url(#live-blur-8)" className="live-glow" style={glow(0.1)} />}

      <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--live-ring)" strokeWidth={stroke} />

      {/* Where activity is: the arc an item just travelled, in the loop's accent. */}
      {arcs.map((a) => {
        const from = a0 + nodeAngle(a.from, n)
        let to = a0 + nodeAngle(a.to, n)
        if (to <= from) to += 360
        return <path key={a.from + '>' + a.to} d={arcPath(cx, cy, r, from + 6, to - 6)} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" data-arc={a.from + '>' + a.to} />
      })}

      {ring.nodes.map((_, i) => (
        <path key={i} d={arrowhead(cx, cy, r, a0 + nodeAngle(i, n) + 180 / n, center ? 6.5 : 5.5)} fill="var(--live-ring)" />
      ))}

      {pilot &&
        n >= 4 &&
        [1, 2].map((t) => {
          // The day-10 and day-25 check-ins as two small ticks on the arc between Pilot and Paid.
          const deg = a0 + nodeAngle(2, n) + ((nodeAngle(3, n) - nodeAngle(2, n)) * t) / 3
          const a = polar(cx, cy, r - 6, deg)
          const b = polar(cx, cy, r + 6, deg)
          return (
            <g key={t}>
              <title>{'Day ' + (t === 1 ? 10 : 25) + ' check-in: ' + (t === 1 ? pilot.day10 : pilot.day25) + ' of ' + pilot.started + ' pilots'}</title>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={2} strokeLinecap="round" />
            </g>
          )
        })}

      {/* The ring's name (two lines at most), the paused mark and its next run, centred inside. */}
      {(() => {
        const name = labelLines(ring.label, center ? 22 : 12)
        const rows = name.length + (ring.paused ? 1 : 0) + 1
        const lh = 15
        const y0 = cy - ((rows - 1) * lh) / 2 + 4
        return (
          <g textAnchor="middle">
            {name.map((ln, i) => (
              <text key={i} x={cx} y={y0 + i * lh} fontSize={center ? 15 : 13} fontWeight={600} fill="var(--fg)">
                {ln}
              </text>
            ))}
            {ring.paused && (
              <text x={cx} y={y0 + name.length * lh} fontSize={11.5} fill="var(--orange)">
                Paused
              </text>
            )}
            <text x={cx} y={y0 + (rows - 1) * lh + 2} fontSize={11.5} fill="var(--fg-46)">
              {countdown}
            </text>
          </g>
        )
      })()}

      {/* A faint halo behind every node that holds items (a little stronger on the centre ring's current steps). */}
      {lit &&
        ring.nodes.map((node, i) =>
          hasItems(node.id) ? (
            <circle key={node.id} cx={polar(cx, cy, r, a0 + nodeAngle(i, n)).x} cy={polar(cx, cy, r, a0 + nodeAngle(i, n)).y} r={nodeR + 2} fill={color} filter="url(#live-blur-4)" className="live-glow" style={glow(center ? 0.42 : 0.26)} data-halo={node.id} />
          ) : null
        )}

      {/* Dots: one per real item, travelling along the ring when it moves on. */}
      {dots.map((d) => {
        const col = d.k % 4
        const row = Math.floor(d.k / 4)
        const x = cx + (col - 1.5) * CELL
        const y = cy - r - nodeR - 6 - row * CELL
        const bloom = lit && !d.hidden && bloomIds.has(d.id)
        return (
          <g key={d.id} style={{ ...origin, transform: 'rotate(' + d.deg + 'deg)', transition: 'transform 1200ms ease-in-out, opacity 600ms', opacity: d.hidden ? 0 : 1 }}>
            {bloom && <circle key={bloomKey.get(d.id)} cx={x} cy={y} r={7} fill={color} filter="url(#live-blur-2)" className="live-bloom live-glow" />}
            <circle cx={x} cy={y} r={2.3} fill={color} />
          </g>
        )
      })}

      {/* Pulses: a lime head with a short soft trail and a soft halo, one lap per scheduled run. */}
      {laps.map((key) => (
        <g key={key} style={{ ...origin, animation: 'live-lap 3000ms linear 1 forwards' }}>
          <path d={arcPath(cx, cy, r, -30, -18)} fill="none" stroke="var(--chart-point)" strokeWidth={3} strokeLinecap="round" filter="url(#live-blur-2)" className="live-glow" style={glow(0.18)} />
          <path d={arcPath(cx, cy, r, -18, -8)} fill="none" stroke="var(--chart-point)" strokeWidth={3} strokeLinecap="round" filter="url(#live-blur-2)" className="live-glow" style={glow(0.34)} />
          <path d={arcPath(cx, cy, r, -8, -1)} fill="none" stroke="var(--chart-point)" strokeWidth={3} strokeLinecap="round" filter="url(#live-blur-2)" className="live-glow" style={glow(0.6)} />
          <circle cx={cx} cy={cy - r} r={8} fill="var(--chart-point)" filter="url(#live-blur-4)" className="live-glow" style={glow(0.4)} />
          <circle cx={cx} cy={cy - r} r={3.6} fill="var(--chart-point)" />
        </g>
      ))}

      {ring.nodes.map((node, i) => {
        const s = state[node.id]
        const deg = a0 + nodeAngle(i, n)
        const p = polar(cx, cy, r, deg)
        const isSel = selected === node.id
        const has = s.count > 0
        const cap = node.cap ? caps[node.cap] : undefined
        const more = capDots(s.here, DOT_CAP).more
        const rows = Math.ceil(Math.min(s.here.length, DOT_CAP) / 4)
        // Labels sit outside the ring on the node's own radial line, past the dots; left side right-aligned, right side left-aligned.
        const lp = polar(cx, cy, r + nodeR + 8 + rows * CELL, deg)
        const side = Math.sin((deg * Math.PI) / 180)
        const upDown = Math.cos((deg * Math.PI) / 180)
        const anchor = Math.abs(side) < 0.3 ? 'middle' : side > 0 ? 'start' : 'end'
        const lines = labelLines(node.label)
        const lh = 15
        const extra = s.dropped > 0 || more > 0 ? 1 : 0
        const total = lines.length + extra
        // Vertical placement: above the node for the top, below for the bottom, centred on the side.
        const y0 = upDown > 0.5 ? lp.y - (total - 1) * lh - 4 : upDown < -0.5 ? lp.y + 12 : lp.y - ((total - 1) * lh) / 2 + 4
        // Gate and cap marks sit on the ring itself, just after and just before the node (clear of the label and the dots).
        const gap = ((nodeR + 8) / r) * (180 / Math.PI)
        const ahead = polar(cx, cy, r, deg + gap)
        const behind = polar(cx, cy, r, deg - gap)
        const textFill = isSel ? 'var(--fg)' : has ? 'var(--fg-70)' : 'var(--fg-46)'
        return (
          <g
            key={node.id}
            role="button"
            tabIndex={0}
            aria-label={ring.label + ': ' + node.label + ', ' + s.count + ' here' + (s.dropped ? ', ' + s.dropped + ' dropped' : '')}
            aria-pressed={isSel}
            data-node={ring.id + ':' + node.id}
            onClick={() => onSelect(node.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSelect(node.id)
              }
            }}
            className="cursor-pointer outline-none"
          >
            <circle cx={p.x} cy={p.y} r={nodeR + 6} fill="transparent" />
            <circle cx={p.x} cy={p.y} r={nodeR} fill="var(--background)" stroke={has || isSel ? color : 'var(--live-ring-calm)'} strokeWidth={has || isSel ? 1.5 : 1} />
            <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize={11.5} fontWeight={500} fill={has ? 'var(--fg)' : 'var(--fg-46)'} className="tabular-nums">
              {s.count}
            </text>
            <text x={lp.x} y={y0} textAnchor={anchor} fontSize={13} fontWeight={isSel ? 600 : 400} fill={textFill} stroke="var(--background)" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">
              {lines.map((ln, li) => (
                <tspan key={li} x={lp.x} dy={li === 0 ? 0 : lh}>
                  {ln}
                </tspan>
              ))}
              {extra === 1 && (
                <tspan x={lp.x} dy={lh} fontSize={12} fill="var(--fg-46)" className="tabular-nums">
                  {more > 0 ? '+' + more : ''}
                  {more > 0 && s.dropped > 0 ? ' · ' : ''}
                  {s.dropped > 0 ? '−' + s.dropped : ''}
                </tspan>
              )}
            </text>
            {s.dropped > 0 && s.topReason && <title>{'−' + s.dropped + ' dropped here · ' + s.topReason}</title>}
            {node.gate && (
              <g>
                <title>{'Waits for a person: ' + node.gate}</title>
                <circle cx={ahead.x} cy={ahead.y} r={6.5} fill="var(--background)" />
                <Lock x={ahead.x - 4.5} y={ahead.y - 4.5} width={9} height={9} strokeWidth={2} color="var(--fg-70)" />
              </g>
            )}
            {cap && cap.cap > 0 && (
              <g>
                <title>{cap.label + ': ' + money(cap.spent) + ' of ' + money(cap.cap)}</title>
                <circle cx={behind.x} cy={behind.y} r={6.5} fill="var(--background)" />
                <Gauge x={behind.x - 4.5} y={behind.y - 4.5} width={9} height={9} strokeWidth={2} color="var(--fg-70)" />
              </g>
            )}
          </g>
        )
      })}
    </g>
  )
}

