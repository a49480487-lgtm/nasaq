import type { Metadata } from 'next'
import { CottonWorkspace } from '@/components/cotton/cotton-workspace'

export const metadata: Metadata = { title: 'Cotton Color Studio' }

export default function CottonPage() {
  return <CottonWorkspace />
}
