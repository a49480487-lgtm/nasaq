import type { Metadata } from 'next'
import { HistoryTable } from '@/components/history/history-table'

export const metadata: Metadata = { title: 'History' }

export default function HistoryPage() {
  return <HistoryTable />
}
