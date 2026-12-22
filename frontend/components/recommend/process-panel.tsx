'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { ParamSlider } from './param-slider'
import type { ProcessParams } from '@/lib/model'

export function ProcessPanel({
  value,
  onChange,
  maxDeltaE,
  onMaxDeltaEChange,
}: {
  value: ProcessParams
  onChange: (p: ProcessParams) => void
  maxDeltaE: number
  onMaxDeltaEChange: (v: number) => void
}) {
  const set = (key: keyof ProcessParams) => (v: number) => onChange({ ...value, [key]: v })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Process & constraints</CardTitle>
        <CardDescription>Exhaust dyeing conditions held fixed during optimization</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <ParamSlider label="Salt (Glauber)" unit="g/L" value={value.salt} onChange={set('salt')} min={0} max={120} step={1} />
        <ParamSlider label="Alkali (soda ash)" unit="g/L" value={value.alkali} onChange={set('alkali')} min={0} max={40} step={0.5} />
        <ParamSlider label="Temperature" unit="°C" value={value.temperature} onChange={set('temperature')} min={30} max={95} step={1} />
        <ParamSlider label="Dyeing time" unit="min" value={value.time} onChange={set('time')} min={10} max={120} step={5} />
        <ParamSlider label="Liquor ratio" unit="1 : x" value={value.liquorRatio} onChange={set('liquorRatio')} min={4} max={20} step={0.5} />
        <Separator />
        <ParamSlider
          label="Max acceptable ΔE00"
          unit="ΔE"
          value={maxDeltaE}
          onChange={onMaxDeltaEChange}
          min={0.3}
          max={5}
          step={0.1}
          hint="Commercial pass/fail tolerance. 1.0 is typical for apparel."
        />
      </CardContent>
    </Card>
  )
}
