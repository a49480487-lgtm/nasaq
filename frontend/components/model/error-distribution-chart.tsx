'use client'

import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'

const config = { count: { label: 'Validation dyeings', color: 'var(--chart-1)' } } satisfies ChartConfig

type Bin = { bin: string; count: number }

export function ErrorDistributionChart({ data, n, within1 }: { data: Bin[]; n: number; within1: number }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Prediction error distribution</CardTitle>
        <CardDescription>ΔE00 between predicted and ground-truth shade · n = {n}</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={config} className="aspect-auto h-64 w-full">
          <BarChart data={data} margin={{ left: 0, right: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="bin" tickLine={false} axisLine={false} tickMargin={8} fontSize={11} tickFormatter={(v: string) => `\u2066${v}\u2069`} />
            <YAxis tickLine={false} axisLine={false} width={32} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="count" radius={[3, 3, 0, 0]}>
              {data.map((d, i) => (
                <Cell key={d.bin} fill={i < 4 ? 'var(--chart-2)' : i < 6 ? 'var(--chart-3)' : 'var(--chart-4)'} />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
        <p className="mt-2 text-xs text-muted-foreground">
          {(within1 * 100).toFixed(1)}% of predictions fall below the commercial tolerance of ΔE00 1.0.
        </p>
      </CardContent>
    </Card>
  )
}
