import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Two icons stacked in one box; `showB` picks which is visible. The outgoing
 * icon blurs as it fades and the incoming one sharpens in (owner's rule for
 * icon swaps). Pass `showB` for a state in React, or leave it off and drive
 * the swap from a CSS ancestor with the `data-swap` selectors in the classes.
 */
export function IconSwap({ a, b, showB, className, aClass, bClass }: { a: ReactNode; b: ReactNode; showB?: boolean; className?: string; aClass?: string; bClass?: string }) {
  const on = 'opacity-100 blur-none'
  const off = 'opacity-0 blur-[4px]'
  return (
    <span aria-hidden className={cn('relative grid size-4 place-items-center', className)}>
      <span className={cn('col-start-1 row-start-1 transition-[opacity,filter] duration-200', showB === undefined ? aClass : showB ? off : on)}>{a}</span>
      <span className={cn('col-start-1 row-start-1 transition-[opacity,filter] duration-200', showB === undefined ? bClass : showB ? on : off)}>{b}</span>
    </span>
  )
}
