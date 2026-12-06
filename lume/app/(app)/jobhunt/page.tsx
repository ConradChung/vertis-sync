import { Suspense } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { JobhuntScreen } from '@/components/jobhunt/JobhuntScreen'
import { PageHead } from '@/components/shell/PageHead'
import { requireOwner } from '@/lib/auth/guards'

export const metadata: Metadata = { title: 'Job hunt' }
export const dynamic = 'force-dynamic'

/** `/jobhunt`: the job hunt tracker's roles table, inside Lume. The data comes from /api/jobhunt/*. */
export default async function JobhuntPage() {
  const auth = await requireOwner()
  if (!auth.ok) notFound()
  return (
    <>
      <PageHead title="Job hunt" />
      <Suspense fallback={null}>
        <JobhuntScreen />
      </Suspense>
    </>
  )
}
