'use client'

import Link from 'next/link'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { useStore } from '@/components/store-provider'
import { Pill, Swatch } from '@/components/shared'

export function InventoryAlerts({ className }: { className?: string }) {
  const { dyes } = useStore()
  const reactive = dyes.filter((d) => d.category === 'Reactive dye')

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Dye stock levels</CardTitle>
        <CardDescription>Relative to reorder point</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/dyes" />}>
            Manage
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-4">
          {reactive.map((d) => {
            const ratio = d.stockKg / (d.reorderKg * 3)
            const low = d.stockKg < d.reorderKg
            return (
              <li key={d.id} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2 text-sm">
                  <Swatch hex={d.hex} className="size-3.5 rounded-sm" label={`${d.name} swatch`} />
                  <span className="flex-1 truncate" data-no-translate>{d.name}</span>
                  {low && <Pill tone="destructive">Reorder</Pill>}
                  <span className="font-mono text-xs text-muted-foreground">{d.stockKg.toLocaleString()} kg</span>
                </div>
                <Progress value={Math.min(100, ratio * 100)} aria-label={`${d.name} stock`} className={low ? '[&_[data-slot=progress-indicator]]:bg-destructive' : '[&_[data-slot=progress-indicator]]:bg-teal'} />
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
