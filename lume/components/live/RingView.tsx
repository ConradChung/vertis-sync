'use client'

import { Gauge, Lock } from 'lucide-react'
import { useRef } from 'react'
import { arrowhead, clusterOffset, nodeAngle, polar } from '@/lib/live/geometry'
import { capDots, DOT_CAP, type NodeState } from '@/lib/live/replay'
import type { Accent, LiveCap, LiveRing } from '@/lib/live/types'

export const ACCENT_VAR: Record<Accent, string> = {
  lime: 'var(--chart-point)',
  indigo: 'var(--indigo)',
  orange: 'var(--orange)',
  yellow: 'var(--yellow)',
  green: 'var(--green)',
  slate: 'var(--slate)',
}

export interface RingViewProps {
  ring: LiveRing
  state: Record<string, NodeState>
  cx: number
  cy: number
  r: number
  /** Smaller type and nodes for the satellite rings. */
  small?: boolean
  selected: string | null
  onSelect: (node: string) => void
  caps: Record<string, LiveCap>
  /** Pulses currently making their lap (one key per pulse). */
  laps: string[]
  /** The countdown line under the title. */
  countdown: string
  pilot?: { started: number; day10: number; day25: number }
  /** The angle of the first node, clockwise from the top. */
  a0?: number
}

/** A long label breaks onto two lines at the space nearest its middle. */
export function labelLines(label: string, max = 13): string[] {
  if (label.length <= max || !label.includes(' ')) return [label]
  const mid = label.length / 2
  let best = -1
  for (let i = 0; i < label.length; i++) if (label[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i
  return [label.slice(0, best), label.slice(best + 1)]
}

const money = (n: number) => '$' + n.toFixed(n < 10 ? 2 : 0)

export function RingView({ ring, state, cx, cy, r, small, selected, onSelect, caps, laps, countdown, pilot, a0 = 0 }: RingViewProps) {
  const n = ring.nodes.length
  const color = ACCENT_VAR[ring.accent]
  const nodeR = small ? 8.5 : 11
  const labelSize = small ? 10.5 : 12
  const dim = !!ring.paused
  // Each item's accumulated angle, so a move always turns the short way round (a wrap from the last node to the first goes forward).
  const angles = useRef(new Map<string, number>())

  // Every item gets one dot, drawn once and rotated to its node: the CSS transition makes it travel along the ring.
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
  const arrows = ring.nodes.map((_, i) => arrowhead(cx, cy, r, a0 + nodeAngle(i, n) + 180 / n, small ? 3.5 : 4.5))

  return (
    <g opacity={dim ? 0.5 : 1} data-ring={ring.id}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--hairline-strong)" strokeWidth={1} />
      {arrows.map((d, i) => (
        <path key={i} d={d} fill="var(--fg-24)" />
      ))}

      {pilot &&
        n >= 4 &&
        [1, 2].map((t) => {
          // The day-10 and day-25 check-ins as two small ticks on the arc between Pilot and Paid.
          const deg = a0 + nodeAngle(2, n) + ((nodeAngle(3, n) - nodeAngle(2, n)) * t) / 3
          const a = polar(cx, cy, r - 5, deg)
          const b = polar(cx, cy, r + 5, deg)
          return (
            <g key={t}>
              <title>{'Day ' + (t === 1 ? 10 : 25) + ' check-in: ' + (t === 1 ? pilot.day10 : pilot.day25) + ' of ' + pilot.started + ' pilots'}</title>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={1.5} strokeLinecap="round" />
            </g>
          )
        })}

      {/* The ring's title, the paused mark and the next run. */}
      <g textAnchor="middle">
        <text x={cx} y={cy - (ring.paused ? 8 : 4)} fontSize={small ? 11 : 13} fontWeight={500} fill="var(--fg)">
          {ring.label}
        </text>
        {ring.paused && (
          <text x={cx} y={cy + 6} fontSize={10.5} fill="var(--orange)">
            Paused
          </text>
        )}
        <text x={cx} y={cy + (ring.paused ? 19 : 12)} fontSize={10.5} fill="var(--fg-46)">
          {countdown}
        </text>
      </g>

      {/* Dots: one per real item, travelling along the ring when it moves on. */}
      {dots.map((d) => {
        const off = clusterOffset(d.k, small ? 5.5 : 6.5, small ? 14 : 17)
        return (
          <g key={d.id} style={{ ...origin, transform: 'rotate(' + d.deg + 'deg)', transition: 'transform 1200ms ease-in-out, opacity 600ms', opacity: d.hidden ? 0 : 1 }}>
            <circle cx={cx + off.x} cy={cy - r + off.y} r={small ? 2.4 : 3} fill={color} />
          </g>
        )
      })}

      {/* Pulses: one lap per scheduled run. */}
      {laps.map((key) => (
        <g key={key} style={{ ...origin, animation: 'live-lap 3000ms linear 1 forwards' }}>
          <circle cx={cx} cy={cy - r} r={small ? 3 : 3.6} fill="var(--chart-point)" />
        </g>
      ))}

      {ring.nodes.map((node, i) => {
        const s = state[node.id]
        const deg = a0 + nodeAngle(i, n)
        const p = polar(cx, cy, r, deg)
        const isSel = selected === node.id
        const cap = node.cap ? caps[node.cap] : undefined
        const more = capDots(s.here, DOT_CAP).more
        // Labels sit outside the ring, anchored by which side the node is on.
        const lp = polar(cx, cy, r + nodeR + 7, deg)
        const side = Math.sin((deg * Math.PI) / 180)
        const outwardRight = side > 0
        const anchor = Math.abs(side) < 0.25 ? 'middle' : outwardRight ? 'start' : 'end'
        const up = Math.cos((deg * Math.PI) / 180) > 0.25
        const dy = up ? 12 : -2
        // Gate and cap marks sit on the ring itself, just after and just before the node (clear of the label and the dots).
        const gap = ((nodeR + 8) / r) * (180 / Math.PI)
        const ahead = polar(cx, cy, r, deg + gap)
        const behind = polar(cx, cy, r, deg - gap)
        const label = small ? node.short : node.label
        const lines = labelLines(label)
        const lh = labelSize + 1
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
            <circle cx={p.x} cy={p.y} r={nodeR + 5} fill="transparent" />
            <circle cx={p.x} cy={p.y} r={nodeR} fill="var(--background)" stroke={isSel ? color : 'var(--hairline-strong)'} strokeWidth={isSel ? 1.5 : 1} />
            <text x={p.x} y={p.y + 3.5} textAnchor="middle" fontSize={small ? 10 : 11.5} fontWeight={500} fill={s.count > 0 ? 'var(--fg)' : 'var(--fg-46)'} className="tabular-nums">
              {s.count}
            </text>
            <text x={lp.x} y={lp.y + dy - (lines.length - 1) * (up ? 0 : lh)} textAnchor={anchor} fontSize={labelSize} fill={isSel ? 'var(--fg)' : 'var(--fg-70)'} fontWeight={isSel ? 500 : 400}>
              {lines.map((ln, li) => (
                <tspan key={li} x={lp.x} dy={li === 0 ? 0 : lh}>
                  {ln}
                </tspan>
              ))}
            </text>
            {(s.dropped > 0 || more > 0) && (
              <text x={lp.x} y={lp.y + dy + (lines.length - 1) * (up ? lh : 0) + (small ? 11 : 12.5)} textAnchor={anchor} fontSize={small ? 9.5 : 10.5} fill="var(--fg-46)" className="tabular-nums">
                {more > 0 ? '+' + more : ''}
                {more > 0 && s.dropped > 0 ? ' · ' : ''}
                {s.dropped > 0 ? '−' + s.dropped + (small || !s.topReason ? '' : ' ' + s.topReason) : ''}
              </text>
            )}
            {node.gate && (
              <g>
                <title>{'Waits for a person: ' + node.gate}</title>
                <circle cx={ahead.x} cy={ahead.y} r={6} fill="var(--background)" />
                <Lock x={ahead.x - 4.5} y={ahead.y - 4.5} width={9} height={9} strokeWidth={2} color="var(--fg-70)" />
              </g>
            )}
            {cap && cap.cap > 0 && (
              <g>
                <title>{cap.label + ': ' + money(cap.spent) + ' of ' + money(cap.cap)}</title>
                <circle cx={behind.x} cy={behind.y} r={6} fill="var(--background)" />
                <Gauge x={behind.x - 4.5} y={behind.y - 4.5} width={9} height={9} strokeWidth={2} color="var(--fg-70)" />
              </g>
            )}
          </g>
        )
      })}
    </g>
  )
}
