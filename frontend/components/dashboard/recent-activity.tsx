'use client'

import Link from 'next/link'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useStore } from '@/components/store-provider'
import { DeltaEPill, StatusPill, Swatch, formatDateTime, usd } from '@/components/shared'

export function RecentActivity({ className }: { className?: string }) {
  const { history } = useStore()
  const recent = history.slice(0, 6)

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Recent recommendations</CardTitle>
        <CardDescription>Latest formulations submitted by the color lab</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/history" />}>
            View all
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {recent.map((h) => (
            <li key={h.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
              <div className="flex shrink-0 -space-x-1.5">
                <Swatch hex={h.targetHex} label={`Target ${h.targetHex}`} className="size-8 ring-2 ring-card" />
                <Swatch hex={h.predictedHex} label={`Predicted ${h.predictedHex}`} className="size-8 ring-2 ring-card" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {h.shadeName} <span className="font-normal text-muted-foreground">· {h.customer}</span>
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  <span className="font-mono">{h.id}</span> · {h.operator} · {formatDateTime(h.createdAt)}
                </p>
              </div>
              <div className="hidden text-right sm:block">
                <p className="font-mono text-sm">{usd(h.cost)}</p>
                <p className="text-xs text-muted-foreground">per kg</p>
              </div>
              <DeltaEPill value={h.deltaE} />
              <div className="hidden w-20 justify-end md:flex">
                <StatusPill status={h.status} />
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
