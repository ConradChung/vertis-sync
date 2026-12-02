import type { Metadata } from 'next'
import { HiringSheet } from '@/components/signals/HiringSheet'
import { SignalsInbox } from '@/components/signals/SignalsInbox'

export const metadata: Metadata = { title: 'Hiring Ops Signal' }

/**
 * `/signals/hiring`: the Signals inbox filtered to hiring signals, then the
 * Hiring Ops sheet it always held (the drafted emails to copy, Sent / Skip,
 * the lanes and this month's spend).
 */
export default function HiringSignalPage() {
  return (
    <div className="flex flex-col gap-5">
      <SignalsInbox fixedSource="hiring" />
      <section aria-label="Drafts and decisions" className="flex flex-col gap-3">
        <h2 className="text-[13px] font-medium text-fg-46">Drafts and decisions</h2>
        <HiringSheet />
      </section>
    </div>
  )
}
