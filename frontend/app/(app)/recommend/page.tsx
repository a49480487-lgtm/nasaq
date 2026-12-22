import type { Metadata } from 'next'
import { RecommendWorkspace } from '@/components/recommend/recommend-workspace'

export const metadata: Metadata = { title: 'Color Recommendation' }

export default function RecommendPage() {
  return <RecommendWorkspace />
}
