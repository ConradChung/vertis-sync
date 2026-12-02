import * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * Lume's card: a flat surface step with a hairline border (the `.glass`
 * recipe, now solid), 16px radius, 16px padding, same as shadcn's Card. Carries
 * `data-slot="card"` so CardHeader / CardTitle / CardContent compose inside it.
 * `variant` is accepted for old call sites and ignored.
 */
function GlassCard({
  className,
  size = 'default',
  variant: _variant,
  ...props
}: React.ComponentProps<'div'> & { size?: 'default' | 'sm'; variant?: 'surface' | 'glass' }) {
  void _variant
  return (
    <div
      data-slot="card"
      data-size={size}
      className={cn(
        'group/card relative flex flex-col gap-(--card-spacing) glass overflow-hidden rounded-2xl py-(--card-spacing) text-sm text-card-foreground [--card-spacing:16px] data-[size=sm]:[--card-spacing:12px]',
        className
      )}
      {...props}
    />
  )
}

export { GlassCard }
