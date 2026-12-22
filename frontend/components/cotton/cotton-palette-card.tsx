'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Pill } from '@/components/shared'
import type { CottonBaseColor, CottonShade } from '@/lib/api'
import { cn } from '@/lib/utils'

export function CottonPaletteCard({
  colors,
  selectedHex,
  selectedShadeId,
  onSelectShade,
}: {
  colors: CottonBaseColor[]
  selectedHex: string
  selectedShadeId: string | null
  onSelectShade: (color: CottonBaseColor, shade: CottonShade) => void
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>10 Base Cotton Colors &amp; Shades</CardTitle>
            <CardDescription>
              Calibrated reactive-dye shades from Very Light to Deep. Click any shade to predict its cotton dyeing recipe.
            </CardDescription>
          </div>
          <Pill tone="teal">{colors.length} colors · {colors.reduce((s, c) => s + c.shades.length, 0)} shades</Pill>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 md:grid-cols-2">
          {colors.map((color) => (
            <div key={color.id} className="rounded-lg border bg-card/50 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="size-3.5 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.15)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)]"
                    style={{ backgroundColor: color.swatch_hex }}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-semibold">{color.name}</span>
                  <span className="text-xs text-muted-foreground">{color.name_ar}</span>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {color.dye_count} {color.dye_count === 1 ? 'dye' : 'dyes'}
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {color.shades.map((shade) => {
                  const isSelected = selectedShadeId === shade.id || (!selectedShadeId && selectedHex.toUpperCase() === shade.hex.toUpperCase())
                  return (
                    <button
                      key={shade.id}
                      type="button"
                      onClick={() => onSelectShade(color, shade)}
                      title={`${shade.name} (${shade.hex}) · RGB(${shade.rgb.r}, ${shade.rgb.g}, ${shade.rgb.b})`}
                      aria-label={`${shade.name} ${shade.hex}`}
                      aria-pressed={isSelected}
                      className={cn(
                        'group flex flex-col items-center gap-1 rounded-md p-1 text-center transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                        isSelected && 'bg-accent ring-2 ring-teal',
                      )}
                    >
                      <span
                        className="block h-9 w-full rounded shadow-[inset_0_0_0_1px_rgb(0_0_0/0.14)] transition-transform group-hover:scale-[1.03] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)]"
                        style={{ backgroundColor: shade.hex }}
                      />
                      <span className="w-full truncate text-[10px] leading-tight text-muted-foreground">
                        {shade.level_id === 'very_light'
                          ? 'V.Light'
                          : shade.level_id === 'med_light'
                            ? 'Med-L'
                            : shade.level_id.charAt(0).toUpperCase() + shade.level_id.slice(1)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
