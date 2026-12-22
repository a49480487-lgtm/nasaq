'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { clamp, hexToHsl, hslToHex, type HSL } from '@/lib/hsl'

const CUSTOMER_STANDARDS = [
  { name: 'Harbor Navy', hex: '#23345C' },
  { name: 'Burgundy', hex: '#6E1F2F' },
  { name: 'Olive Drab', hex: '#5F6136' },
  { name: 'Terracotta', hex: '#B05A3C' },
  { name: 'Deep Teal', hex: '#1F5A5E' },
  { name: 'Saffron', hex: '#E0A526' },
  { name: 'Dusty Rose', hex: '#C9989A' },
  { name: 'Khaki', hex: '#A8956B' },
]
// 12 hue families x 3 depths (dark / mid / light) + neutrals: a ready-made shade chart
const FAMILY = Array.from({ length: 12 }, (_, i) => i * 30).flatMap((h) =>
  [30, 50, 72].map((l) => ({ name: `Hue ${h}° · L ${l}`, hex: hslToHex({ h, s: 55, l }) })),
)
const NEUTRALS = [10, 22, 34, 46, 58, 70, 82, 92].map((l) => ({ name: `Grey ${l}`, hex: hslToHex({ h: 0, s: 0, l }) }))
const SHADE_STEPS = [14, 24, 34, 44, 54, 64, 74, 84, 92]
const STORAGE_KEY = 'tci.user-colors'
const MAX_USER = 20

function useUserColors() {
  const [colors, setColors] = useState<string[]>([])
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
      if (Array.isArray(raw)) setColors(raw.filter((c) => typeof c === 'string' && /^#[0-9A-F]{6}$/i.test(c)))
    } catch {
      /* storage unavailable: presets just won't persist */
    }
  }, [])
  const save = (next: string[]) => {
    setColors(next)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }
  return {
    colors,
    add: (hex: string) => save([hex, ...colors.filter((c) => c !== hex)].slice(0, MAX_USER)),
    remove: (hex: string) => save(colors.filter((c) => c !== hex)),
  }
}

function Swatch({
  hex,
  label,
  selected,
  onPick,
  onRemove,
  className,
}: {
  hex: string
  label?: string
  selected: boolean
  onPick: (hex: string) => void
  onRemove?: (hex: string) => void
  className?: string
}) {
  return (
    <div className={cn('group relative', className)}>
      <button
        type="button"
        onClick={() => onPick(hex)}
        onContextMenu={onRemove ? (e) => (e.preventDefault(), onRemove(hex)) : undefined}
        title={label ? `${label} ${hex}` : hex}
        aria-label={label ? `${label} ${hex}` : hex}
        aria-pressed={selected}
        className={cn(
          'block aspect-square w-full rounded-[5px] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.14)] transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          selected && 'ring-2 ring-teal ring-offset-1 ring-offset-card',
        )}
        style={{ backgroundColor: hex }}
      />
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${hex} from my colors`}
          onClick={() => onRemove(hex)}
          className="absolute -top-1.5 -right-1.5 hidden size-4 items-center justify-center rounded-full bg-foreground text-background group-focus-within:flex group-hover:flex"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [hsl, setHsl] = useState<HSL>(() => hexToHsl(value))
  const user = useUserColors()
  const area = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)

  // keep the internal HSL in sync when the colour is changed from outside (hex box, preset, "use closest")
  useEffect(() => {
    setHsl((prev) => (hslToHex(prev) === value.toUpperCase() ? prev : hexToHsl(value, prev.h)))
  }, [value])

  const commit = useCallback(
    (next: HSL) => {
      const n = { h: ((next.h % 360) + 360) % 360, s: clamp(next.s, 0, 100), l: clamp(next.l, 2, 98) }
      setHsl(n)
      onChange(hslToHex(n))
    },
    [onChange],
  )

  const fromPointer = (e: React.PointerEvent) => {
    const r = area.current!.getBoundingClientRect()
    const x = clamp((e.clientX - r.left) / r.width, 0, 1)
    const y = clamp((e.clientY - r.top) / r.height, 0, 1)
    commit({ h: x * 360, s: (1 - y) * 100, l: hsl.l })
  }

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2
    const moves: Record<string, Partial<HSL>> = {
      ArrowLeft: { h: hsl.h - step * 3.6 },
      ArrowRight: { h: hsl.h + step * 3.6 },
      ArrowUp: { s: hsl.s + step },
      ArrowDown: { s: hsl.s - step },
    }
    if (moves[e.key]) {
      e.preventDefault()
      commit({ ...hsl, ...moves[e.key] })
    }
  }

  const L = hsl.l
  const hueStops = [0, 60, 120, 180, 240, 300, 360].map((h) => `hsl(${h} 100% ${L}%)`).join(', ')
  const upper = value.toUpperCase()

  return (
    <div className="flex flex-col gap-4">
      {/* 2-D palette: hue (left to right) x saturation (top to bottom) at the chosen lightness */}
      <div
        ref={area}
        role="group"
        tabIndex={0}
        aria-label="Color palette. Left and right arrows change hue, up and down arrows change saturation. Hold Shift for bigger steps."
        onKeyDown={onKey}
        onPointerDown={(e) => {
          dragging.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          fromPointer(e)
        }}
        onPointerMove={(e) => dragging.current && fromPointer(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        className="relative h-36 w-full cursor-crosshair touch-none overflow-hidden rounded-lg shadow-[inset_0_0_0_1px_rgb(0_0_0/0.14)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        style={{
          backgroundImage: `linear-gradient(to bottom, hsl(0 0% ${L}% / 0), hsl(0 0% ${L}%)), linear-gradient(to right, ${hueStops})`,
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgb(0_0_0/0.55)]"
          style={{ left: `${(hsl.h / 360) * 100}%`, top: `${100 - hsl.s}%`, backgroundColor: value }}
        />
      </div>
      <p className="sr-only" aria-live="polite">
        Hue {Math.round(hsl.h)} degrees, saturation {Math.round(hsl.s)} percent, lightness {Math.round(hsl.l)} percent
      </p>

      {/* lightness slider */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <label htmlFor="picker-lightness" className="font-medium text-muted-foreground">
            Lightness
          </label>
          <span className="font-mono text-muted-foreground">{Math.round(hsl.l)}%</span>
        </div>
        <input
          id="picker-lightness"
          type="range"
          min={2}
          max={98}
          step={1}
          value={Math.round(hsl.l)}
          onChange={(e) => commit({ ...hsl, l: Number(e.target.value) })}
          className="tci-range w-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          style={{
            background: `linear-gradient(to right, hsl(${hsl.h} ${hsl.s}% 2%), hsl(${hsl.h} ${hsl.s}% 50%), hsl(${hsl.h} ${hsl.s}% 98%))`,
          }}
        />
      </div>

      {/* shades of the current colour, dark to light */}
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Shades of this color</p>
        <div className="grid grid-cols-9 gap-1">
          {SHADE_STEPS.map((l) => {
            const hex = hslToHex({ h: hsl.h, s: hsl.s, l })
            return (
              <Swatch key={l} hex={hex} label={`Lightness ${l}%`} selected={Math.abs(hsl.l - l) < 5} onPick={() => commit({ ...hsl, l })} />
            )
          })}
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Customer standards</p>
        <div className="grid grid-cols-8 gap-1.5">
          {CUSTOMER_STANDARDS.map((p) => (
            <Swatch key={p.hex} hex={p.hex} label={p.name} selected={upper === p.hex} onPick={onChange} />
          ))}
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Shade chart</p>
        <div className="grid grid-cols-12 gap-1">
          {FAMILY.map((p) => (
            <Swatch key={p.hex + p.name} hex={p.hex} label={p.name} selected={upper === p.hex} onPick={onChange} />
          ))}
        </div>
        <div className="mt-1 grid grid-cols-8 gap-1.5">
          {NEUTRALS.map((p) => (
            <Swatch key={p.hex} hex={p.hex} label={p.name} selected={upper === p.hex} onPick={onChange} />
          ))}
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <p className="text-xs font-medium text-muted-foreground">My colors</p>
          <button
            type="button"
            onClick={() => user.add(upper)}
            disabled={user.colors.includes(upper)}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="size-3" aria-hidden="true" />
            Add current color
          </button>
        </div>
        {user.colors.length ? (
          <div className="grid grid-cols-8 gap-1.5">
            {user.colors.map((hex) => (
              <Swatch key={hex} hex={hex} selected={upper === hex} onPick={onChange} onRemove={user.remove} />
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Saved colors appear here. Click × or right-click a swatch to remove it.</p>
        )}
      </div>
    </div>
  )
}
