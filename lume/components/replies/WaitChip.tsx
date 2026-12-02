import { Clock } from 'lucide-react'
import { waitingOf } from '@/lib/replies/waiting'
import { cn } from '@/lib/utils'

/**
 * How long a row has waited, as a small chip: neutral grey until it passes
 * 5 minutes, then the same chip with red text (an alarm, the one place red
 * text stays; no tinted fill).
 */
export function WaitChip({ since, now, className }: { since: string; now: Date | number; className?: string }) {
  const w = waitingOf(since, now)
  return (
    <span
      data-wait
      data-overdue={w.overdue ? '1' : undefined}
      title={w.overdue ? 'Waiting over 5 minutes' : 'Waiting'}
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1 rounded-lg px-2 text-[12px] tabular-nums',
        'bg-secondary',
        w.overdue ? 'font-medium text-red' : 'text-fg-46',
        className
      )}
    >
      <Clock className="size-3" strokeWidth={w.overdue ? 2 : 1.75} aria-hidden />
      {w.label}
      {w.overdue && <span className="sr-only"> — over 5 minutes</span>}
    </span>
  )
}
