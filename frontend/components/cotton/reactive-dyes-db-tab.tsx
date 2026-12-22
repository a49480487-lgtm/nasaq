'use client'

import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Pill, Swatch, usd } from '@/components/shared'
import { apiCreateReactiveDye, apiDeleteReactiveDye, type ReactiveDyeRecord } from '@/lib/api'
import { isValidHex, normalizeHex } from '@/lib/color'

const DYE_TYPES = ['Bifunctional (MCT/VS)', 'Vinyl Sulfone (VS)', 'High-Exhaustion (HE)', 'Fluorotriazine (FN)', 'Phthalocyanine VS']
const COLOR_FAMILIES = ['Yellow', 'Red', 'Blue', 'Orange', 'Green', 'Purple', 'Olive', 'Brown', 'Navy', 'Charcoal']

export function ReactiveDyesDbTab({
  dyes,
  onChanged,
}: {
  dyes: ReactiveDyeRecord[]
  onChanged: () => void
}) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [commercialName, setCommercialName] = useState('')
  const [manufacturer, setManufacturer] = useState('')
  const [ciName, setCiName] = useState('')
  const [dyeType, setDyeType] = useState(DYE_TYPES[0])
  const [colorFamily, setColorFamily] = useState(COLOR_FAMILIES[0])
  const [hex, setHex] = useState('#2B63B5')
  const [lightHex, setLightHex] = useState('#9BB7E3')
  const [darkHex, setDarkHex] = useState('#143366')
  const [price, setPrice] = useState(20)
  const [maxPct, setMaxPct] = useState(3.5)
  const [temp, setTemp] = useState(60)
  const [ph, setPh] = useState(11.0)
  const [notes, setNotes] = useState('')

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!commercialName.trim() || !manufacturer.trim() || !isValidHex(hex)) return
    setSaving(true)
    setError(null)
    try {
      const mainHex = normalizeHex(hex)
      await apiCreateReactiveDye({
        commercial_name: commercialName.trim(),
        manufacturer: manufacturer.trim(),
        ci_name: ciName.trim(),
        dye_type: dyeType,
        color_family: colorFamily,
        hex: mainHex,
        shades: [
          { label: 'Light (0.25% owf)', pct_owf: 0.25, hex: isValidHex(lightHex) ? normalizeHex(lightHex) : mainHex },
          { label: 'Medium (1.0% owf)', pct_owf: 1.0, hex: mainHex },
          { label: 'Dark (2.5% owf)', pct_owf: 2.5, hex: isValidHex(darkHex) ? normalizeHex(darkHex) : mainHex },
        ],
        price_usd_kg: price,
        max_pct_owf: maxPct,
        recommended_temp_c: temp,
        recommended_ph: ph,
        notes: notes.trim(),
      })
      setCommercialName('')
      setManufacturer('')
      setCiName('')
      setNotes('')
      setOpen(false)
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add reactive dye')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    try {
      await apiDeleteReactiveDye(id)
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete dye')
    }
  }

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 border-b py-4">
        <div>
          <CardTitle>Cotton Reactive Dyes Database</CardTitle>
          <CardDescription>
            Commercial names, manufacturers, reactive dye classes, and Light / Medium / Dark shade profiles.
          </CardDescription>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus data-icon="inline-start" />
          Add Reactive Dye
        </Button>
      </CardHeader>

      {error && <p className="px-6 py-2 text-xs text-destructive">{error}</p>}

      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Commercial Name</TableHead>
              <TableHead>Manufacturer</TableHead>
              <TableHead>AI Model Support</TableHead>
              <TableHead>Color &amp; Shades</TableHead>
              <TableHead className="text-right">Temp / pH</TableHead>
              <TableHead className="text-right">Price / kg</TableHead>
              <TableHead className="pr-4 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {dyes.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="pl-4">
                  <div className="flex items-center gap-3">
                    <Swatch hex={d.hex} className="size-8 rounded-md" label={`${d.commercial_name} swatch`} />
                    <div>
                      <p className="flex flex-wrap items-center gap-1.5 font-medium">
                        <span data-no-translate>{d.commercial_name}</span>
                        {d.is_shared === false && <Pill tone="warning">Private</Pill>}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-mono">{d.code}</span> · {d.dye_type}
                        {d.ci_name ? ` · ${d.ci_name}` : ''}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="font-medium text-muted-foreground">{d.manufacturer}</TableCell>
                <TableCell>
                  <div className="flex flex-col items-start gap-1">
                    {d.model_supported ? (
                      <Pill tone="teal">AI Calibrated ({d.model_slot})</Pill>
                    ) : (
                      <Pill tone="neutral">Catalog Only · Needs Spectra</Pill>
                    )}
                    <span className="max-w-48 truncate text-[10px] text-muted-foreground" title={d.calibration_source}>
                      {d.has_spectrum ? 'K/S spectrum verified' : 'No K/S spectrum'}
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium">{d.color_family}</span>
                    <div className="flex items-center gap-1.5">
                      {d.shades.map((s) => (
                        <span
                          key={s.label}
                          title={`${s.label} (${s.hex})`}
                          className="inline-block h-4 w-6 rounded-sm shadow-[inset_0_0_0_1px_rgb(0_0_0/0.15)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)]"
                          style={{ backgroundColor: s.hex }}
                        />
                      ))}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-right font-mono text-xs">
                  {d.recommended_temp_c}°C · pH {d.recommended_ph?.toFixed(1) ?? '—'}
                </TableCell>
                <TableCell className="text-right font-mono">{usd(d.price_usd_kg, 2)}</TableCell>
                <TableCell className="pr-4 text-right">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={d.is_shared !== false}
                    title={d.is_shared !== false ? 'Shared base catalog dyes cannot be deleted' : `Delete ${d.commercial_name}`}
                    onClick={() => handleDelete(d.id)}
                  >
                    <Trash2 />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <form onSubmit={handleAdd} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Register Cotton Reactive Dye</DialogTitle>
              <DialogDescription>Add commercial name, manufacturer, dye class, and Light/Medium/Dark shade swatches.</DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 flex flex-col gap-1.5">
                <Label htmlFor="rd-name" className="text-xs">Commercial Name</Label>
                <Input id="rd-name" required value={commercialName} onChange={(e) => setCommercialName(e.target.value)} placeholder="e.g. Remazol Red RB 133%" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="rd-mfg" className="text-xs">Manufacturer</Label>
                <Input id="rd-mfg" required value={manufacturer} onChange={(e) => setManufacturer(e.target.value)} placeholder="e.g. DyStar / Huntsman" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="rd-ci" className="text-xs">C.I. Name</Label>
                <Input id="rd-ci" value={ciName} onChange={(e) => setCiName(e.target.value)} placeholder="e.g. C.I. Reactive Red 198" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs">Reactive Dye Type</Label>
                <Select value={dyeType} onValueChange={(v) => v && setDyeType(v)}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DYE_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs">Color Family</Label>
                <Select value={colorFamily} onValueChange={(v) => v && setColorFamily(v)}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {COLOR_FAMILIES.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-2 grid grid-cols-3 gap-2">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="rd-lhex" className="text-xs">Light Shade</Label>
                  <div className="flex gap-1">
                    <input type="color" value={isValidHex(lightHex) ? normalizeHex(lightHex) : '#9BB7E3'} onChange={(e) => setLightHex(e.target.value.toUpperCase())} className="h-9 w-9 cursor-pointer rounded border bg-transparent p-0.5" />
                    <Input id="rd-lhex" value={lightHex} onChange={(e) => setLightHex(e.target.value)} className="font-mono text-xs uppercase" />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="rd-mhex" className="text-xs">Medium Shade</Label>
                  <div className="flex gap-1">
                    <input type="color" value={isValidHex(hex) ? normalizeHex(hex) : '#2B63B5'} onChange={(e) => setHex(e.target.value.toUpperCase())} className="h-9 w-9 cursor-pointer rounded border bg-transparent p-0.5" />
                    <Input id="rd-mhex" value={hex} onChange={(e) => setHex(e.target.value)} className="font-mono text-xs uppercase" />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="rd-dhex" className="text-xs">Dark Shade</Label>
                  <div className="flex gap-1">
                    <input type="color" value={isValidHex(darkHex) ? normalizeHex(darkHex) : '#143366'} onChange={(e) => setDarkHex(e.target.value.toUpperCase())} className="h-9 w-9 cursor-pointer rounded border bg-transparent p-0.5" />
                    <Input id="rd-dhex" value={darkHex} onChange={(e) => setDarkHex(e.target.value)} className="font-mono text-xs uppercase" />
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="rd-price" className="text-xs">Price (USD / kg)</Label>
                <Input id="rd-price" type="number" step="0.1" min="0" value={price} onChange={(e) => setPrice(Number(e.target.value))} className="font-mono" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="rd-max" className="text-xs">Max % owf</Label>
                <Input id="rd-max" type="number" step="0.5" min="0.5" max="15" value={maxPct} onChange={(e) => setMaxPct(Number(e.target.value))} className="font-mono" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="rd-temp" className="text-xs">Recommended Temp (°C)</Label>
                <Input id="rd-temp" type="number" min="30" max="95" value={temp} onChange={(e) => setTemp(Number(e.target.value))} className="font-mono" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="rd-ph" className="text-xs">Recommended pH</Label>
                <Input id="rd-ph" type="number" step="0.1" min="4" max="14" value={ph} onChange={(e) => setPh(Number(e.target.value))} className="font-mono" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save Dye'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
