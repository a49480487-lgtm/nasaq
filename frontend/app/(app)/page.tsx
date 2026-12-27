import Link from 'next/link'
import { ArrowRight, Pipette } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/shared'
import { ShadeShelf } from '@/components/dashboard/shade-shelf'
import { KpiGrid } from '@/components/dashboard/kpi-grid'
import { RecentActivity } from '@/components/dashboard/recent-activity'
import { InventoryAlerts } from '@/components/dashboard/inventory-alerts'

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Production overview"
        description="Shade-matching performance, recipe costs and lab activity from your saved history."
        actions={
          <Button nativeButton={false} render={<Link href="/recommend" />}>
            <Pipette data-icon="inline-start" />
            New recommendation
          </Button>
        }
      />
      <ShadeShelf />
      <div className="flex flex-col gap-6">
        <KpiGrid />
        <div className="grid gap-6 xl:grid-cols-3">
          <RecentActivity className="xl:col-span-2" />
          <InventoryAlerts />
        </div>
        <Link
          href="/model"
          className="group flex items-center justify-between rounded-lg border bg-card px-5 py-4 text-sm transition-colors hover:border-teal/50"
        >
          <span>
            <span className="font-medium">Model information</span>
            <span className="text-muted-foreground"> · live metrics, training domain and known limitations</span>
          </span>
          <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </>
  )
}
