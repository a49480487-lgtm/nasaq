'use client'

import { useId } from 'react'
import { Slider } from '@/components/ui/slider'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function ParamSlider({
  label,
  unit,
  value,
  onChange,
  min,
  max,
  step,
  hint,
}: {
  label: string
  unit?: string
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  step: number
  hint?: string
}) {
  const id = useId()
  const clamp = (v: number) => Math.min(max, Math.max(min, v))

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={id} className="text-xs font-medium">
          {label}
        </Label>
        <div className="flex items-center gap-1.5">
          <Input
            id={id}
            type="number"
            inputMode="decimal"
            value={value}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const v = Number.parseFloat(e.target.value)
              if (!Number.isNaN(v)) onChange(clamp(v))
            }}
            className="h-7 w-20 px-2 text-right font-mono text-xs"
          />
          {unit && <span className="w-10 text-xs text-muted-foreground">{unit}</span>}
        </div>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        aria-label={label}
        onValueChange={(v) => onChange(Array.isArray(v) ? v[0] : (v as number))}
      />
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}
