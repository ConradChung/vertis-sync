'use client'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { StageGlyph } from '@/components/ui/marks'
import { initials, relShort } from '@/lib/crm/client'
import { cn } from '@/lib/utils'

/** Small shared CRM pieces: avatar initials, source / stage / campaign badges, mono relative time. */

export function LeadAvatar({ name, email, className }: { name: string | null; email: string; className?: string }) {
  return (
    <Avatar className={cn('size-7 shrink-0', className)}>
      <AvatarFallback className="bg-secondary font-mono text-[10px] text-foreground">{initials(name, email)}</AvatarFallback>
    </Avatar>
  )
}

export function SourceBadge({ source }: { source: string }) {
  return (
    <Badge variant="outline" className="h-5 rounded-lg border-border bg-(--glass-fill) px-2 text-[11px] font-normal text-muted-foreground lowercase">
      {source}
    </Badge>
  )
}

export function StageBadge({ stage, className }: { stage: string; className?: string }) {
  return (
    <Badge
      variant="secondary"
      className={cn('h-5 gap-1.5 rounded-sm px-1.5 text-[11px] font-normal whitespace-nowrap text-fg-70', className)}
    >
      <StageGlyph stage={stage} className="size-3" />
      {stage}
    </Badge>
  )
}

export function CampaignBadge({ name }: { name: string }) {
  return (
    <Badge variant="outline" className="h-5 max-w-[160px] rounded-lg border-border bg-(--glass-fill) px-2 text-[10px] font-normal text-muted-foreground">
      <span className="truncate">{name}</span>
    </Badge>
  )
}

export function RelTime({ iso, now, className }: { iso: string | null; now?: number; className?: string }) {
  return (
    <time dateTime={iso ?? undefined} title={iso ? new Date(iso).toLocaleString() : undefined} className={cn('font-mono text-[11px] text-muted-foreground tabular-nums', className)}>
      {relShort(iso, now)}
    </time>
  )
}
