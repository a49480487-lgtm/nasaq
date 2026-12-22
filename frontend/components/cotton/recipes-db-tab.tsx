'use client'

import { useState } from 'react'
import { FileDown, FlaskConical, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DeltaEPill, Pill, Swatch } from '@/components/shared'
import { apiDeleteDyeingRecipe, apiRecordMeasurement, type DyeingRecipeRecord } from '@/lib/api'
import { isValidHex, normalizeHex } from '@/lib/color'
import { exportDyeingReportPdf } from '@/lib/pdf-report'

const STATUS_TONE: Record<string, 'success' | 'teal' | 'warning' | 'destructive' | 'neutral'> = {
  Approved: 'success',
  'Lab Trial': 'teal',
  Planned: 'warning',
  Rejected: 'destructive',
}

export function RecipesDbTab({
  recipes,
  onChanged,
}: {
  recipes: DyeingRecipeRecord[]
  onChanged: () => void
}) {
  const [editing, setEditing] = useState<DyeingRecipeRecord | null>(null)
  const [actualHex, setActualHex] = useState('#B05A3C')
  const [actualL, setActualL] = useState('')
  const [actualA, setActualA] = useState('')
  const [actualB, setActualB] = useState('')
  const [ph, setPh] = useState('')
  const [status, setStatus] = useState('Approved')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const openMeasure = (r: DyeingRecipeRecord) => {
    setEditing(r)
    setActualHex(r.actual_hex ?? r.predicted_hex)
    setActualL(r.actual_lab ? String(r.actual_lab.L) : String(r.predicted_lab.L))
    setActualA(r.actual_lab ? String(r.actual_lab.a) : String(r.predicted_lab.a))
    setActualB(r.actual_lab ? String(r.actual_lab.b) : String(r.predicted_lab.b))
    setPh(r.ph != null ? String(r.ph) : '11.0')
    setStatus(r.status === 'Planned' ? 'Lab Trial' : r.status)
    setNotes(r.lab_notes ?? '')
  }

  const handleSaveMeasurement = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing) return
    setSaving(true)
    try {
      const hasLab = actualL !== '' && actualA !== '' && actualB !== ''
      await apiRecordMeasurement(editing.id, {
        actual_hex: isValidHex(actualHex) ? normalizeHex(actualHex) : undefined,
        actual_lab: hasLab ? { L: Number(actualL), a: Number(actualA), b: Number(actualB) } : undefined,
        ph: ph !== '' ? Number(ph) : null,
        status,
        lab_notes: notes,
      })
      setEditing(null)
      onChanged()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    await apiDeleteDyeingRecipe(id)
    onChanged()
  }

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b py-4">
        <CardTitle>Dyeing Formulations &amp; Actual Lab Measurements</CardTitle>
        <CardDescription>
          Full cotton dyeing records: dyes (% owf &amp; grams), fabric weight &amp; GSM, water &amp; liquor ratio, salt, alkali, temperature, duration, pH, and actual spectrophotometer results.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Formulation</TableHead>
              <TableHead>Fabric &amp; Batch</TableHead>
              <TableHead>Dyes ({'1–3'})</TableHead>
              <TableHead>Process (Water / Salt / Alkali / Temp / pH)</TableHead>
              <TableHead>Target / Pred / Actual</TableHead>
              <TableHead className="text-right">ΔE2000</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="pr-4 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recipes.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="pl-4">
                  <p className="font-medium">{r.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {r.code} · {r.color_family} ({r.shade_level})
                  </p>
                </TableCell>
                <TableCell>
                  <p className="text-xs font-medium">{r.fabric_type}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {r.fabric_weight_kg} kg · {r.fabric_gsm} GSM
                  </p>
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-0.5 text-xs">
                    {r.dyes.map((d, i) => (
                      <span key={i} className="font-mono text-[11px]">
                        {d.commercial_name}: <strong>{d.pct_owf}%</strong> ({d.quantity_g.toFixed(0)}g)
                      </span>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  <p className="font-mono text-[11px]">
                    {r.water_liters}L (1:{r.liquor_ratio}) · Salt {r.salt_gL}g/L ({r.salt_kg}kg)
                  </p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    Alkali {r.alkali_gL}g/L ({r.alkali_kg}kg) · {r.temperature_c}°C · {r.time_min}m · pH {r.ph?.toFixed(1) ?? '—'}
                  </p>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1.5">
                    <Swatch hex={r.target_hex} className="size-6" label={`Target ${r.target_hex}`} />
                    <Swatch hex={r.predicted_hex} className="size-6" label={`Predicted ${r.predicted_hex}`} />
                    {r.actual_hex ? (
                      <Swatch hex={r.actual_hex} className="size-6 ring-1 ring-success" label={`Actual ${r.actual_hex}`} />
                    ) : (
                      <span className="inline-flex size-6 items-center justify-center rounded-md border border-dashed text-[10px] text-muted-foreground" title="No actual measurement yet">
                        —
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex flex-col items-end gap-1">
                    <div className="flex items-center gap-1 text-[11px]">
                      <span className="text-muted-foreground">Pred</span>
                      <DeltaEPill value={r.predicted_delta_e} />
                    </div>
                    {r.actual_delta_e != null && (
                      <div className="flex items-center gap-1 text-[11px]">
                        <span className="text-muted-foreground">Lab</span>
                        <DeltaEPill value={r.actual_delta_e} />
                      </div>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <Pill tone={STATUS_TONE[r.status] ?? 'neutral'}>{r.status}</Pill>
                </TableCell>
                <TableCell className="pr-4 text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="outline"
                      size="icon-sm"
                      title="Export dyeing batch report (PDF)"
                      onClick={() =>
                        exportDyeingReportPdf({
                          title: r.name,
                          code: r.code,
                          date: r.created_at.slice(0, 10),
                          fabricType: r.fabric_type,
                          fabricGsm: r.fabric_gsm,
                          fabricWeightKg: r.fabric_weight_kg,
                          shadeDepth: r.shade_level,
                          targetHex: r.target_hex,
                          targetLab: r.target_lab,
                          predictedHex: r.predicted_hex,
                          predictedLab: r.predicted_lab,
                          predictedDeltaE: r.predicted_delta_e,
                          actualHex: r.actual_hex,
                          actualLab: r.actual_lab,
                          actualDeltaE: r.actual_delta_e,
                          uncertainty: r.uncertainty,
                          modelVersion: r.model_version,
                          dataSource: r.data_source,
                          dyes: r.dyes,
                          waterLiters: r.water_liters,
                          liquorRatio: r.liquor_ratio,
                          saltGL: r.salt_gL,
                          saltKg: r.salt_kg,
                          alkaliGL: r.alkali_gL,
                          alkaliKg: r.alkali_kg,
                          temperatureC: r.temperature_c,
                          timeMin: r.time_min,
                          ph: r.ph,
                          notes: r.lab_notes,
                        })
                      }
                    >
                      <FileDown />
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openMeasure(r)} title="Record actual dyeing lab measurement">
                      <FlaskConical data-icon="inline-start" />
                      Lab Result
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => handleDelete(r.id)} aria-label={`Delete ${r.name}`}>
                      <Trash2 />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {recipes.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                  No formulations saved yet. Generate a recipe in Cotton Prediction and save it here.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          {editing && (
            <form onSubmit={handleSaveMeasurement} className="flex flex-col gap-4">
              <DialogHeader>
                <DialogTitle>Record Actual Dyeing Result · {editing.code}</DialogTitle>
                <DialogDescription>
                  Enter spectrophotometer CIELAB (L*, a*, b*) or measured HEX and bath pH. Actual ΔE2000 vs target ({editing.target_hex}) is computed automatically.
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-3 flex flex-col gap-1.5">
                  <Label htmlFor="m-hex" className="text-xs">Measured HEX</Label>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={isValidHex(actualHex) ? normalizeHex(actualHex) : '#888888'}
                      onChange={(e) => setActualHex(e.target.value.toUpperCase())}
                      className="h-9 w-10 cursor-pointer rounded border bg-transparent p-0.5"
                    />
                    <Input id="m-hex" value={actualHex} onChange={(e) => setActualHex(e.target.value)} className="font-mono uppercase" />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="m-l" className="text-xs">Measured L*</Label>
                  <Input id="m-l" type="number" step="0.1" value={actualL} onChange={(e) => setActualL(e.target.value)} className="font-mono" />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="m-a" className="text-xs">Measured a*</Label>
                  <Input id="m-a" type="number" step="0.1" value={actualA} onChange={(e) => setActualA(e.target.value)} className="font-mono" />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="m-b" className="text-xs">Measured b*</Label>
                  <Input id="m-b" type="number" step="0.1" value={actualB} onChange={(e) => setActualB(e.target.value)} className="font-mono" />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="m-ph" className="text-xs">Bath pH</Label>
                  <Input id="m-ph" type="number" step="0.1" min="4" max="14" value={ph} onChange={(e) => setPh(e.target.value)} className="font-mono" />
                </div>
                <div className="col-span-2 flex flex-col gap-1">
                  <Label className="text-xs">Status</Label>
                  <Select value={status} onValueChange={(v) => v && setStatus(v)}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Planned">Planned</SelectItem>
                      <SelectItem value="Lab Trial">Lab Trial</SelectItem>
                      <SelectItem value="Approved">Approved</SelectItem>
                      <SelectItem value="Rejected">Rejected</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-3 flex flex-col gap-1">
                  <Label htmlFor="m-notes" className="text-xs">Lab Notes</Label>
                  <Input id="m-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Levelness, fastness, or shade notes" />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save Measurement'}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  )
}
