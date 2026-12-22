'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

type Row = { family: string; deltaE: number; samples: number }

/**
 * Bars drawn as HTML rather than SVG: under RTL an SVG axis label is placed by the
 * text anchor and overruns the plot, so the family names live in their own column.
 */
export function HueAccuracyChart({ data, mean }: { data: Row[]; mean: number }) {
  const max = Math.max(mean, ...data.map((d) => d.deltaE), 0.001) * 1.2
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`

  return (
    <Card>
      <CardHeader>
        <CardTitle>Accuracy by shade family</CardTitle>
        <CardDescription>Mean ΔE00 per hue family · dashed line is overall mean</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2">
          {data.map((row) => (
            <div key={row.family} className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_2.75rem] items-center gap-2">
              <span className="text-[11px] leading-tight text-muted-foreground">{row.family}</span>
              <span className="relative block h-4 rounded-[3px] bg-[var(--chart-1)]/12">
                <span
                  className="absolute inset-y-0 block rounded-[3px] bg-[var(--chart-1)]"
                  style={{ insetInlineStart: 0, width: pct(row.deltaE) }}
                />
                <span
                  className="absolute inset-y-0 block border-s border-dashed border-[var(--teal)]"
                  style={{ insetInlineStart: pct(mean) }}
                />
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">{row.deltaE.toFixed(2)}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_2.75rem] gap-2 text-[10px] text-muted-foreground">
          <span />
          <span className="flex justify-between font-mono">
            <span>0</span>
            <span>{(max / 2).toFixed(2)}</span>
            <span>{max.toFixed(2)}</span>
          </span>
          <span />
        </div>
      </CardContent>
    </Card>
  )
}
