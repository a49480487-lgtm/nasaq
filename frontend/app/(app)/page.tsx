import Link from 'next/link'
import { ArrowRight, Pipette } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DemoNotice, PageHeader } from '@/components/shared'
import { KpiGrid } from '@/components/dashboard/kpi-grid'
import { AccuracyTrendChart } from '@/components/dashboard/accuracy-trend-chart'
import { DyeConsumptionChart } from '@/components/dashboard/dye-consumption-chart'
import { RecentActivity } from '@/components/dashboard/recent-activity'
import { InventoryAlerts } from '@/components/dashboard/inventory-alerts'

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Production overview"
        description="Shade-matching performance, recipe costs and lab activity across the last 12 weeks."
        actions={
          <Button nativeButton={false} render={<Link href="/recommend" />}>
            <Pipette data-icon="inline-start" />
            New recommendation
          </Button>
        }
      />
      <Link
        href="/start"
        className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary px-5 py-4 ring-1 ring-border transition-colors hover:bg-secondary/80"
      >
        <div>
          <div className="text-[15px] font-semibold">New here? Start the guided match</div>
          <div className="mt-0.5 text-[12.5px] text-muted-foreground">
            Six steps: operation, fabric, target colour, conditions, recommendations, save. About two minutes.
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-sm font-medium">
          Start <ArrowRight className="size-4" />
        </span>
      </Link>
      <DemoNotice>The top cards and the recent list come from your saved history. The weekly performance and dye consumption charts are sample data. Stock levels come from your Dyes & Prices page.</DemoNotice>
      <div className="flex flex-col gap-6">
        <KpiGrid />
        <div className="grid gap-6 xl:grid-cols-3">
          <AccuracyTrendChart className="xl:col-span-2" />
          <InventoryAlerts />
        </div>
        <div className="grid gap-6 xl:grid-cols-3">
          <RecentActivity className="xl:col-span-2" />
          <DyeConsumptionChart />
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
