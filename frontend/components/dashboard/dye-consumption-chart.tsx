'use client'

import { Bar, BarChart, CartesianGrid, XAxis } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { DYE_CONSUMPTION } from '@/lib/sample-data'

const config = {
  yellow: { label: 'Yellow 145', color: 'oklch(0.8 0.15 85)' },
  red: { label: 'Red 195', color: 'oklch(0.56 0.19 22)' },
  blue: { label: 'Blue 222', color: 'oklch(0.36 0.11 262)' },
} satisfies ChartConfig

export function DyeConsumptionChart({ className }: { className?: string }) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Dye consumption</CardTitle>
        <CardDescription>kg per month · down 16% since optimized recipes</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={config} className="aspect-auto h-64 w-full">
          <BarChart data={DYE_CONSUMPTION} margin={{ left: 0, right: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Bar dataKey="blue" stackId="a" fill="var(--color-blue)" />
            <Bar dataKey="red" stackId="a" fill="var(--color-red)" />
            <Bar dataKey="yellow" stackId="a" fill="var(--color-yellow)" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
