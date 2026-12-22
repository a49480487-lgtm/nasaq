import type { Metadata } from 'next'
import { RamanWorkspace } from '@/components/raman/raman-workspace'
import { PageHeader } from '@/components/shared'

export const metadata: Metadata = { title: 'Raman Analysis' }

export default function RamanPage() {
  return (
    <>
      <PageHeader
        title="Raman analysis"
        description="Classify a Raman spectrum of a dyed fabric: dye colour group and exposure (fading) stage."
      />
      <RamanWorkspace />
    </>
  )
}
