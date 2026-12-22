import type { Metadata } from 'next'
import { DyesManager } from '@/components/dyes/dyes-manager'

export const metadata: Metadata = { title: 'Dyes & Prices' }

export default function DyesPage() {
  return <DyesManager />
}
