'use client'

import { Card } from '@/components/ui/card'
import { formatLab, gradeDeltaE, hexToRgb, type Lab } from '@/lib/color'
import { DeltaEPill } from '@/components/shared'

export function ColorComparison({
  targetHex,
  targetLab,
  predictedHex,
  predictedLab,
  deltaE,
  predictedLabel,
  uncertainty,
  maxDeltaE = 1,
}: {
  targetHex: string
  targetLab: Lab
  predictedHex: string
  predictedLab: Lab
  deltaE: number
  predictedLabel: string
  uncertainty: number
  maxDeltaE?: number
}) {
  const grade = gradeDeltaE(deltaE, maxDeltaE)
  const dL = predictedLab.L - targetLab.L
  const da = predictedLab.a - targetLab.a
  const db = predictedLab.b - targetLab.b

  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="grid grid-cols-2">
        <SwatchBlock hex={targetHex} lab={targetLab} title="Target" />
        <SwatchBlock hex={predictedHex} lab={predictedLab} title={predictedLabel} />
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t px-5 py-3 text-sm">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">ΔE2000</span>
          <DeltaEPill value={deltaE} />
          <span className="text-xs text-muted-foreground">{grade.label}</span>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
          <span>{`ΔL*\u00a0${signed(dL)}`}</span>
          <span>{`Δa*\u00a0${signed(da)}`}</span>
          <span>{`Δb*\u00a0${signed(db)}`}</span>
        </div>
        <div className="ml-auto text-xs text-muted-foreground">
          <span dir="ltr" className="inline-block font-mono">{`\u00b1${uncertainty.toFixed(2)}\u00a0ΔE (1σ)`}</span>
        </div>
      </div>
    </Card>
  )
}

function SwatchBlock({ hex, lab, title }: { hex: string; lab: Lab; title: string }) {
  const rgb = hexToRgb(hex)
  return (
    <figure className="flex flex-col">
      <div className="h-36 md:h-44" style={{ backgroundColor: hex }} role="img" aria-label={`${title} color ${hex}`} />
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-r px-5 py-3 last:border-r-0">
        <div>
          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{title}</p>
          <p className="font-mono text-sm font-medium">{hex.toUpperCase()}</p>
          <p className="font-mono text-[11px] text-muted-foreground">
            RGB({rgb.r}, {rgb.g}, {rgb.b})
          </p>
        </div>
        <p className="text-right font-mono text-[11px] text-muted-foreground">{formatLab(lab)}</p>
      </figcaption>
    </figure>
  )
}

const signed = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`
