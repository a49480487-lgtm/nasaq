'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Pill } from '@/components/shared'
import { apiReach, type ReachResponse } from '@/lib/api'
import { hexToLab, isValidHex, normalizeHex } from '@/lib/color'
import type { ProcessParams } from '@/lib/model'
import { FabricSwatch } from '@/components/dye/fabric-swatch'
import { ColorPicker } from './color-picker'

type Reach = { state: 'loading' } | { state: 'ok'; data: ReachResponse } | { state: 'error' }

function useReach(hex: string, process: ProcessParams): Reach {
  const [reach, setReach] = useState<Reach>({ state: 'loading' })
  const key = JSON.stringify(process)
  useEffect(() => {
    const ctrl = new AbortController()
    setReach({ state: 'loading' })
    const t = setTimeout(() => {
      apiReach({ target_hex: hex, process }, ctrl.signal)
        .then((data) => setReach({ state: 'ok', data }))
        .catch((e) => e?.name !== 'AbortError' && setReach({ state: 'error' }))
    }, 450)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [hex, key])
  return reach
}

function GamutStatus({ reach, tolerance, onUseClosest }: { reach: Reach; tolerance: number; onUseClosest: (hex: string) => void }) {
  if (reach.state === 'loading')
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground" aria-live="polite">
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Checking dye gamut…
      </p>
    )
  if (reach.state === 'error') return <p className="text-xs text-muted-foreground">Gamut check unavailable (backend offline).</p>

  const { best_delta_e: de, closest_hex: closest } = reach.data
  const inside = de <= tolerance
  const edge = !inside && de <= tolerance * 2
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium">Dye gamut</span>
        <Pill tone={inside ? 'success' : edge ? 'warning' : 'destructive'}>
          {inside ? 'Reachable' : edge ? 'Near the edge' : 'Outside your dyes'}
        </Pill>
      </div>
      <p className="text-xs text-muted-foreground">
        {inside
          ? `Closest match with your dyes is ΔE00 ${de.toFixed(2)}.`
          : `Your Yellow/Red/Blue dyes get no closer than ΔE00 ${de.toFixed(2)} to this shade (tolerance ${tolerance.toFixed(1)}).`}
      </p>
      {!inside && (
        <div className="flex items-center gap-2">
          <span className="size-6 shrink-0 rounded-md shadow-[inset_0_0_0_1px_rgb(0_0_0/0.14)]" style={{ backgroundColor: closest }} aria-hidden="true" />
          <span className="font-mono text-xs">{closest}</span>
          <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={() => onUseClosest(closest)}>
            Use closest color
          </Button>
        </div>
      )}
    </div>
  )
}

export function TargetColorPanel({
  value,
  onChange,
  process,
  maxDeltaE,
  dyed,
}: {
  value: string
  onChange: (hex: string) => void
  process: ProcessParams
  maxDeltaE: number
  dyed: { hex: string; batch: number }
}) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const lab = hexToLab(value)
  const reach = useReach(value, process)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Target shade</CardTitle>
        <CardDescription>Drag on the palette, set lightness, type a hex code or pick a preset</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <FabricSwatch hex={dyed.hex} batch={dyed.batch} className="h-56" />
        <div className="flex gap-3">
          <span
            className="block size-20 shrink-0 rounded-lg shadow-[inset_0_0_0_1px_rgb(0_0_0/0.14)]"
            style={{ backgroundColor: value }}
            aria-hidden="true"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Label htmlFor="target-hex" className="text-xs">
              Hex
            </Label>
            <Input
              id="target-hex"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value)
                if (isValidHex(e.target.value)) onChange(normalizeHex(e.target.value))
              }}
              onBlur={() => setDraft(value)}
              className="font-mono uppercase"
              spellCheck={false}
              aria-invalid={!isValidHex(draft)}
            />
            <dl className="grid grid-cols-3 gap-1 font-mono text-[11px] text-muted-foreground">
              <div>
                <dt className="sr-only">Lightness</dt>
                <dd>{`L*\u00a0${lab.L.toFixed(1)}`}</dd>
              </div>
              <div>
                <dt className="sr-only">a</dt>
                <dd>{`a*\u00a0${lab.a.toFixed(1)}`}</dd>
              </div>
              <div>
                <dt className="sr-only">b</dt>
                <dd>{`b*\u00a0${lab.b.toFixed(1)}`}</dd>
              </div>
            </dl>
          </div>
        </div>

        <GamutStatus reach={reach} tolerance={maxDeltaE} onUseClosest={onChange} />
        <ColorPicker value={value} onChange={onChange} />
      </CardContent>
    </Card>
  )
}
