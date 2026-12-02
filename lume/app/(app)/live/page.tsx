import type { Metadata } from 'next'
import { LiveScreen } from '@/components/live/LiveScreen'

export const metadata: Metadata = { title: 'Live' }
export const dynamic = 'force-dynamic'

/** `/live`: every pipeline as a loop, with real items moving round it. Read only. */
export default function LivePage() {
  return (
    <>
      <h1 className="sr-only">Live</h1>
      <LiveScreen />
    </>
  )
}
