'use client'

import { useMemo, useState } from 'react'
import { CartesianGrid, ReferenceArea, ReferenceLine, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, type ChartConfig } from '@/components/ui/chart'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usd } from '@/components/shared'
import type { Candidate, Recommendation } from '@/lib/model'

const config = {
  explored: { label: 'Explored', color: 'var(--chart-5)' },
  front: { label: 'Pareto front', color: 'var(--chart-2)' },
} satisfies ChartConfig

type Point = Candidate & { x: number; y: number }

export function ParetoChart({
  candidates,
  front,
  recommendations,
  selectedId,
  onSelect,
  maxDeltaE,
}: {
  candidates: Candidate[]
  front: Candidate[]
  recommendations: Recommendation[]
  selectedId: string | null
  onSelect: (id: string) => void
  maxDeltaE: number
}) {
  const [view, setView] = useState<'focus' | 'all'>('focus')

  const { explored, frontPts, recPts, selectedPt, yMax, xMax } = useMemo(() => {
    const toPt = (c: Candidate): Point => ({ ...c, x: c.cost, y: c.deltaE })
    const frontCap = Math.max(maxDeltaE * 2.5, 4, ...recommendations.map((r) => r.candidate.deltaE * 1.5))
    const visibleFront = front.filter((c) => view === 'all' || c.deltaE <= frontCap)
    const yMax = view === 'all' ? Math.ceil(Math.max(...candidates.map((c) => c.deltaE))) : Math.ceil(frontCap)
    const xMax =
      view === 'all'
        ? Math.max(...candidates.map((c) => c.cost))
        : Math.max(...visibleFront.map((c) => c.cost), ...recommendations.map((r) => r.candidate.cost)) * 1.6
    const inView = (c: Candidate) => c.deltaE <= yMax && c.cost <= xMax
    return {
      explored: candidates.filter((c) => !c.onFront && inView(c)).map(toPt),
      frontPts: visibleFront.map(toPt),
      recPts: recommendations.map((r) => toPt(r.candidate)),
      selectedPt: candidates.filter((c) => c.id === selectedId).map(toPt),
      yMax,
      xMax: Number(xMax.toFixed(2)),
    }
  }, [candidates, front, recommendations, selectedId, maxDeltaE, view])

  const handleClick = (data: unknown) => {
    const id = (data as { payload?: Point })?.payload?.id ?? (data as Point)?.id
    if (id) onSelect(id)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pareto front · accuracy vs. cost</CardTitle>
        <CardDescription>
          {candidates.length} formulations evaluated · {front.length} non-dominated · click any point to inspect
        </CardDescription>
        <CardAction>
          <Tabs value={view} onValueChange={(v) => setView(v as typeof view)}>
            <TabsList>
              <TabsTrigger value="focus">Focus</TabsTrigger>
              <TabsTrigger value="all">All</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ChartContainer config={config} className="aspect-auto h-80 w-full">
          <ScatterChart margin={{ top: 8, right: 12, bottom: 16, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <ReferenceArea y1={0} y2={Math.min(maxDeltaE, yMax)} fill="var(--teal)" fillOpacity={0.06} />
            <XAxis
              type="number"
              dataKey="x"
              name="Cost"
              domain={[0, xMax]}
              tickFormatter={(v) => `$${Number(v).toFixed(2)}`}
              tickLine={false}
              axisLine={false}
              label={{ value: 'Formulation cost (USD / kg fabric)', position: 'insideBottom', offset: -10, fontSize: 11, fill: 'var(--muted-foreground)' }}
            />
            <YAxis
              type="number"
              dataKey="y"
              name="ΔE00"
              domain={[0, yMax]}
              allowDataOverflow
              tickLine={false}
              axisLine={false}
              width={44}
              label={{ value: 'ΔE00', angle: -90, position: 'insideLeft', offset: 14, fontSize: 11, fill: 'var(--muted-foreground)' }}
            />
            <ZAxis range={[28, 28]} />
            <ReferenceLine
              y={maxDeltaE}
              stroke="var(--teal)"
              strokeDasharray="5 4"
              label={{ value: `Tolerance ΔE ${maxDeltaE.toFixed(1)}`, position: 'insideTopRight', fontSize: 11, fill: 'var(--teal)' }}
            />
            <Tooltip cursor={{ strokeDasharray: '3 3' }} content={<ParetoTooltip />} />
            <Scatter name="Explored" data={explored} fill="var(--color-explored)" fillOpacity={0.35} onClick={handleClick} className="cursor-pointer" isAnimationActive={false} />
            <Scatter
              name="Pareto front"
              data={frontPts}
              fill="var(--color-front)"
              line={{ stroke: 'var(--color-front)', strokeWidth: 2 }}
              lineType="joint"
              onClick={handleClick}
              className="cursor-pointer"
              isAnimationActive={false}
            />
            <Scatter
              name="Recommended"
              data={recPts}
              isAnimationActive={false}
              onClick={handleClick}
              className="cursor-pointer"
              shape={(props: { cx?: number; cy?: number; payload?: Point }) => (
                <g>
                  <circle cx={props.cx} cy={props.cy} r={8} fill="var(--teal)" fillOpacity={0.18} />
                  <circle cx={props.cx} cy={props.cy} r={5} fill={props.payload?.hex} stroke="var(--card)" strokeWidth={2} />
                </g>
              )}
            />
            <Scatter
              name="Selected"
              data={selectedPt}
              isAnimationActive={false}
              shape={(props: { cx?: number; cy?: number }) => (
                <circle cx={props.cx} cy={props.cy} r={11} fill="none" stroke="var(--foreground)" strokeWidth={1.75} />
              )}
            />
          </ScatterChart>
        </ChartContainer>
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
          <Legend className="bg-chart-5/50" label="Explored recipe" />
          <Legend className="bg-chart-2" label="Pareto-optimal" />
          <Legend className="bg-teal ring-4 ring-teal/20" label="Recommended" />
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-full ring-[1.5px] ring-foreground" aria-hidden="true" />
            Selected
          </span>
        </div>
      </CardContent>
    </Card>
  )
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2.5 rounded-full ${className}`} aria-hidden="true" />
      {label}
    </span>
  )
}

function ParetoTooltip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <div className="mb-1.5 flex items-center gap-2">
        <span className="size-4 rounded" style={{ backgroundColor: p.hex }} aria-hidden="true" />
        <span className="font-mono font-medium">{p.id}</span>
        {p.onFront && <span className="text-teal">Pareto</span>}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono">
        <span className="text-muted-foreground">ΔE00</span>
        <span className="text-right">{p.deltaE.toFixed(2)}</span>
        <span className="text-muted-foreground">Cost</span>
        <span className="text-right">{usd(p.cost)}</span>
        <span className="text-muted-foreground">Y / R / B</span>
        <span className="text-right">
          {p.recipe.yellow.toFixed(2)} / {p.recipe.red.toFixed(2)} / {p.recipe.blue.toFixed(2)}
        </span>
      </div>
    </div>
  )
}
