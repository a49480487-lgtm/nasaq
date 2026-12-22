'use client'

import { Crosshair, Scale, Wallet } from 'lucide-react'
import { DeltaEPill, Swatch, usd } from '@/components/shared'
import type { Recommendation } from '@/lib/model'
import { cn } from '@/lib/utils'
import { useLang } from '@/components/lang-provider'
import { plainDelta, ROLE } from '@/lib/plain'

const AR_SUMMARY: Record<string, string> = {
  accuracy: 'أعلى فرصة إن الوصفة تعدّي السماحية',
  balanced: 'أحسن دقة مقابل التكلفة',
  cost: 'أرخص وصفة متاحة، وممكن ما توصلش للهدف',
}

const ICONS = { accuracy: Crosshair, balanced: Scale, cost: Wallet }

export function RecommendationCards({
  recommendations,
  targetHex,
  selectedId,
  onSelect,
  maxDeltaE,
}: {
  recommendations: Recommendation[]
  targetHex: string
  selectedId: string | null
  onSelect: (id: string) => void
  maxDeltaE: number
}) {
  const { lang } = useLang()
  return (
    <div className="grid gap-4 md:grid-cols-3" role="radiogroup" aria-label="Recommended formulations">
      {recommendations.map((rec) => {
        const c = rec.candidate
        const Icon = ICONS[rec.kind]
  const selected = selectedId === c.id
        const pass = c.deltaE <= maxDeltaE
        const plain = plainDelta(c.deltaE, lang)
        return (
          <button
            key={rec.kind}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onSelect(c.id)}
            className={cn(
              'group flex flex-col rounded-xl border bg-card text-left text-card-foreground transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              selected ? 'border-teal shadow-[0_0_0_1px_var(--teal)]' : 'hover:border-foreground/20',
            )}
          >
            <div className="flex items-center gap-2 px-4 pt-4">
              <span
                className={cn(
                  'flex size-7 items-center justify-center rounded-md',
                  selected ? 'bg-teal text-teal-foreground' : 'bg-muted text-muted-foreground',
                )}
              >
                <Icon className="size-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{ROLE[lang][rec.kind] || rec.label}</p>
                <p className="truncate text-[11px] text-muted-foreground">{lang === 'ar' ? AR_SUMMARY[rec.kind] : rec.label + ' - ' + rec.summary}</p>
              </div>
            </div>

            <div className="mx-4 mt-4 flex h-16 overflow-hidden rounded-lg shadow-[inset_0_0_0_1px_rgb(0_0_0/0.08)]">
              <div className="flex-1" style={{ backgroundColor: targetHex }} aria-hidden="true" />
              <div className="flex-1" style={{ backgroundColor: c.hex }} aria-hidden="true" />
            </div>
            <div className="mx-4 mt-1 flex justify-between font-mono text-[10px] text-muted-foreground">
              <span>Target</span>
              <span>{c.hex}</span>
            </div>

            <div className="mx-4 mt-3">
              <p className="text-[12.5px] font-medium">{plain.verdict}</p>
              <p className="text-[11.5px] text-muted-foreground">{plain.headline}</p>
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-px border-y bg-border sm:grid-cols-4">
              <Metric label="Colour difference (ΔE00)">
                <DeltaEPill value={c.deltaE} />
              </Metric>
              <Metric label="Chance of passing">
                <span
                  className={cn(
                    'font-mono text-sm font-medium',
                    (c.pPass ?? 0) >= 0.9 ? 'text-success' : (c.pPass ?? 0) >= 0.5 ? 'text-amber-600' : 'text-destructive',
                  )}
                >
                  {c.pPass === undefined ? '—' : `${Math.round(c.pPass * 100)}%`}
                </span>
              </Metric>
              <Metric label="90% worst case">
                <span className="font-mono text-sm font-medium">ΔE ≤ {c.uncertainty.toFixed(2)}</span>
              </Metric>
              <Metric label="Cost / kg">
                <span className="font-mono text-sm font-medium">{usd(c.cost)}</span>
              </Metric>
            </dl>

            <div className="flex items-center gap-3 px-4 py-3 font-mono text-xs">
              <RecipeChip hex="#F2B705" v={c.recipe.yellow} label="Y" />
              <RecipeChip hex="#C1121F" v={c.recipe.red} label="R" />
              <RecipeChip hex="#1D3A8A" v={c.recipe.blue} label="B" />
              <span
                className={cn(
                  'ml-auto font-sans text-[11px] font-medium',
                  (c.pPass ?? 0) >= 0.9 ? 'text-success' : (c.pPass ?? 0) >= 0.5 ? 'text-amber-600' : 'text-destructive',
                )}
              >
                {(c.pPass ?? 0) >= 0.9
                  ? 'Likely to pass'
                  : (c.pPass ?? 0) >= 0.5
                    ? 'May pass, confirm with a lab dip'
                    : pass
                      ? 'Close, but the interval is wide'
                      : 'Outside tolerance'}
              </span>
            </div>
          </button>
        )
      })}
    </div>
  )
}

function Metric({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 bg-card px-4 py-2.5">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function RecipeChip({ hex, v, label }: { hex: string; v: number; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <Swatch hex={hex} className="size-2.5 rounded-full" label={`${label} dye`} />
      {v.toFixed(2)}
    </span>
  )
}
