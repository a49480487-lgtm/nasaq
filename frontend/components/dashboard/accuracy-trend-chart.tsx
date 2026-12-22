'use client'

import { useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { WEEKLY_TREND } from '@/lib/sample-data'

const config = {
  recommendations: { label: 'Recommendations', color: 'var(--chart-2)' },
  avgDeltaE: { label: 'Mean ΔE00', color: 'var(--chart-1)' },
  firstTimeRight: { label: 'First-time-right %', color: 'var(--chart-1)' },
} satisfies ChartConfig

export function AccuracyTrendChart({ className }: { className?: string }) {
  const [metric, setMetric] = useState<'avgDeltaE' | 'firstTimeRight'>('avgDeltaE')

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Matching performance</CardTitle>
        <CardDescription>Weekly volume and shade accuracy, weeks 36–47</CardDescription>
        <CardAction>
          <Tabs value={metric} onValueChange={(v) => setMetric(v as typeof metric)}>
            <TabsList>
              <TabsTrigger value="avgDeltaE">ΔE00</TabsTrigger>
              <TabsTrigger value="firstTimeRight">Right-first-time</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ChartContainer config={config} className="aspect-auto h-72 w-full">
          <ComposedChart data={WEEKLY_TREND} margin={{ left: 0, right: 0, top: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="week" tickLine={false} axisLine={false} tickMargin={8} />
            <YAxis yAxisId="count" tickLine={false} axisLine={false} width={32} />
            <YAxis
              yAxisId="metric"
              orientation="right"
              tickLine={false}
              axisLine={false}
              width={40}
              domain={metric === 'avgDeltaE' ? [0, 1.5] : [60, 100]}
            />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar yAxisId="count" dataKey="recommendations" fill="var(--color-recommendations)" radius={[3, 3, 0, 0]} barSize={18} fillOpacity={0.85} />
            <Line
              yAxisId="metric"
              dataKey={metric}
              type="monotone"
              stroke={`var(--color-${metric})`}
              strokeWidth={2.5}
              dot={{ r: 3, fill: 'var(--card)', strokeWidth: 2 }}
            />
          </ComposedChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
