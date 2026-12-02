import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CrmScreen } from '@/components/crm/CrmScreen'

export const metadata: Metadata = { title: 'Pipeline' }

export default function CrmPage() {
  return (
    <>
      <Suspense>
        <CrmScreen />
      </Suspense>
    </>
  )
}
