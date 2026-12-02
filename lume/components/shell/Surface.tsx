import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/**
 * The one flat surface a page sits on (borderless and unpadded on phones, so every page starts on the 16px gutter) (owner's design rules, 2026-11-26):
 * sections inside are set apart by whitespace, not by cards or dividers.
 * 16px radius, 20px padding; inner controls are 8px.
 */
export function Surface({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('glass flex flex-col gap-12 rounded-2xl p-5 max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0', className)} {...props} />
}
