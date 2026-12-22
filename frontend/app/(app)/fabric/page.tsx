import type { Metadata } from 'next'
import { FabricWorkspace } from '@/components/fabric/fabric-workspace'
import { PageHeader } from '@/components/shared'

export const metadata: Metadata = { title: 'Fabric Properties' }

export default function FabricPage() {
  return (
    <>
      <PageHeader
        title="Fabric properties"
        description="Predict fabric weight (GSM) and thickness of a knitted fabric from its knitting parameters."
      />
      <FabricWorkspace />
    </>
  )
}
