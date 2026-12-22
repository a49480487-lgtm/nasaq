'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ParamSlider } from './param-slider'
import { MAX_CONCENTRATION, type Recipe } from '@/lib/model'

const DYES: { key: keyof Recipe; label: string; color: string }[] = [
  { key: 'yellow', label: 'Yellow 145', color: '#F2B705' },
  { key: 'red', label: 'Red 195', color: '#C1121F' },
  { key: 'blue', label: 'Blue 222', color: '#1D3A8A' },
]

export function DyeInputsPanel({ value, onChange }: { value: Recipe; onChange: (r: Recipe) => void }) {
  const total = value.yellow + value.red + value.blue

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dye concentrations</CardTitle>
        <CardDescription>
          Manual recipe in % owf · total <span className="font-mono text-foreground">{total.toFixed(2)}%</span>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {DYES.map((d) => (
          <div key={d.key} className="flex gap-3">
            <span className="mt-1 h-auto w-1 shrink-0 rounded-full" style={{ backgroundColor: d.color }} aria-hidden="true" />
            <div className="flex-1">
              <ParamSlider
                label={d.label}
                unit="% owf"
                value={value[d.key]}
                onChange={(v) => onChange({ ...value, [d.key]: v })}
                min={0}
                max={MAX_CONCENTRATION}
                step={0.01}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
