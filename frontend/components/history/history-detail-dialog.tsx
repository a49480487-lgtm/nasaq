'use client'

import { Check, FlaskConical, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DeltaEPill, StatusPill, formatDateTime, usd } from '@/components/shared'
import { useStore } from '@/components/store-provider'
import type { HistoryEntry } from '@/lib/sample-data'

const STRATEGY_LABEL = { accuracy: 'Best color match', balanced: 'Balanced', cost: 'Lowest cost' }

export function HistoryDetailDialog({ entry, onOpenChange }: { entry: HistoryEntry | null; onOpenChange: (open: boolean) => void }) {
  const { setHistoryStatus } = useStore()

  return (
    <Dialog open={!!entry} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        {entry && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {entry.shadeName} <StatusPill status={entry.status} />
              </DialogTitle>
              <DialogDescription>
                <span className="font-mono">{entry.id}</span> · {entry.customer} · {entry.operator} · {formatDateTime(entry.createdAt)}
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-2 overflow-hidden rounded-lg border">
              {[
                { t: 'Target', hex: entry.targetHex },
                { t: 'Predicted', hex: entry.predictedHex },
              ].map((s) => (
                <figure key={s.t}>
                  <div className="h-24" style={{ backgroundColor: s.hex }} role="img" aria-label={`${s.t} ${s.hex}`} />
                  <figcaption className="px-3 py-2 text-xs">
                    <span className="text-muted-foreground">{s.t}</span> <span className="font-mono">{s.hex}</span>
                  </figcaption>
                </figure>
              ))}
            </div>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-3">
              <Item label="ΔE00">
                <DeltaEPill value={entry.deltaE} />
              </Item>
              <Item label="Cost / kg">{usd(entry.cost)}</Item>
              <Item label="Uncertainty">±{entry.uncertainty.toFixed(2)}</Item>
              <Item label="Yellow 145">{entry.recipe.yellow.toFixed(3)} %</Item>
              <Item label="Red 195">{entry.recipe.red.toFixed(3)} %</Item>
              <Item label="Blue 222">{entry.recipe.blue.toFixed(3)} %</Item>
              <Item label="Salt / alkali">
                {entry.process.salt} / {entry.process.alkali} g/L
              </Item>
              <Item label="Temp / time">
                {entry.process.temperature} °C / {entry.process.time} min
              </Item>
              <Item label="Liquor ratio">1 : {entry.process.liquorRatio}</Item>
              <Item label="Strategy">{STRATEGY_LABEL[entry.strategy]}</Item>
              <Item label="Fabric" className="col-span-2">
                <span className="font-sans">{entry.fabric}</span>
              </Item>
            </dl>

            <DialogFooter className="sm:justify-between">
              <Button variant="outline" onClick={() => setHistoryStatus(entry.id, 'Lab trial')} disabled={entry.status === 'Lab trial'}>
                <FlaskConical data-icon="inline-start" />
                Send to lab trial
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setHistoryStatus(entry.id, 'Rejected')} disabled={entry.status === 'Rejected'}>
                  <X data-icon="inline-start" />
                  Reject
                </Button>
                <Button onClick={() => setHistoryStatus(entry.id, 'Approved')} disabled={entry.status === 'Approved'}>
                  <Check data-icon="inline-start" />
                  Approve
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Item({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-mono">{children}</dd>
    </div>
  )
}
