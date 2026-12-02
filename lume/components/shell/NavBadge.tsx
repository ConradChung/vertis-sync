import { badgeText } from '@/lib/approvals/view'
import { Dot } from '@/components/ui/marks'
import { cn } from '@/lib/utils'

/** The pending-approvals count on a nav item; renders nothing at 0. */
export function NavBadge({ count, className }: { count: number | null | undefined; className?: string }) {
  const text = badgeText(count)
  if (!text) return null
  return (
    <span
      data-nav-badge
      className={cn('inline-flex h-[18px] min-w-[18px] items-center justify-center gap-1 rounded-full bg-secondary px-1.5 text-[11px] leading-none font-medium text-fg-70 tabular-nums', className)}
    >
      <Dot tone="orange" className="size-1" />
      {text}
      <span className="sr-only"> waiting for approval</span>
    </span>
  )
}
