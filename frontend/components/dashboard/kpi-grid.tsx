'use client'

import { Card } from '@/components/ui/card'
import { useStore } from '@/components/store-provider'

export function KpiGrid() {
  const { history } = useStore()
  const approved = history.filter((h) => h.status === 'Approved').length
  const decided = history.filter((h) => h.status === 'Approved' || h.status === 'Rejected').length

  const n = history.length
  const mean = (f: (h: (typeof history)[number]) => number) => (n ? history.reduce((t, h) => t + f(h), 0) / n : null)
  const dE = mean((h) => h.deltaE)
  const cost = mean((h) => h.cost)
  const kpis = [
    { label: 'Saved recommendations', value: String(n), hint: 'In your history' },
    { label: 'Mean predicted ΔE00', value: dE === null ? '—' : dE.toFixed(2), hint: 'Lower is better' },
    {
      label: 'First-time-right rate',
      value: decided ? `${Math.round((approved / decided) * 100)}%` : '—',
      hint: `${approved} of ${decided} lab decisions`,
    },
    { label: 'Avg. recipe cost / kg', value: cost === null ? '—' : `$${cost.toFixed(3)}`, hint: 'Dyes + salt + alkali' },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {kpis.map((k) => (
        <Card key={k.label} className="gap-0 px-5 py-4">
          <p className="text-[11px] font-medium tracking-[0.02em] text-muted-foreground">{k.label}</p>
          <p className="mt-2 text-[26px] leading-none font-semibold tracking-[-0.02em] tabular-nums">{k.value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{k.hint}</p>
        </Card>
      ))}
    </div>
  )
}
