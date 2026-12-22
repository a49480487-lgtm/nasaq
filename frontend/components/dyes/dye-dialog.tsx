'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { isValidHex, normalizeHex } from '@/lib/color'
import type { Dye } from '@/lib/sample-data'

const EMPTY: Omit<Dye, 'id'> = {
  name: '',
  ciName: '',
  category: 'Reactive dye',
  hex: '#5B6B8C',
  price: 20,
  stockKg: 0,
  reorderKg: 100,
  supplier: '',
  updatedAt: '',
}

export function DyeDialog({
  open,
  onOpenChange,
  dye,
  nextId,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  dye: Dye | null
  nextId: string
  onSave: (dye: Dye) => void
}) {
  const [form, setForm] = useState<Dye>(dye ?? { ...EMPTY, id: nextId })
  const set = <K extends keyof Dye>(k: K, v: Dye[K]) => setForm((f) => ({ ...f, [k]: v }))
  const valid = form.name.trim().length > 0 && isValidHex(form.hex) && form.price > 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!valid) return
            onSave({ ...form, hex: normalizeHex(form.hex), updatedAt: new Date().toISOString().slice(0, 10) })
          }}
          className="flex flex-col gap-5"
        >
          <DialogHeader>
            <DialogTitle>{dye ? `Edit ${dye.name}` : 'Add material'}</DialogTitle>
            <DialogDescription>
              {dye?.modelSlot
                ? `Linked to the optimizer as the ${dye.modelSlot} input. Price updates change recommendation costs.`
                : 'Register a dye or auxiliary chemical in the color kitchen.'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Commercial name" id="name" className="col-span-2">
              <Input id="name" value={form.name} onChange={(e) => set('name', e.target.value)} required />
            </Field>
            <Field label="C.I. name" id="ci">
              <Input id="ci" value={form.ciName} onChange={(e) => set('ciName', e.target.value)} />
            </Field>
            <Field label="Category" id="category">
              <Select value={form.category} onValueChange={(v) => set('category', v as Dye['category'])}>
                <SelectTrigger id="category" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Reactive dye">Reactive dye</SelectItem>
                  <SelectItem value="Auxiliary">Auxiliary</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Supplier" id="supplier">
              <Input id="supplier" value={form.supplier} onChange={(e) => set('supplier', e.target.value)} />
            </Field>
            <Field label="Swatch" id="hex">
              <div className="flex gap-2">
                <input
                  type="color"
                  value={isValidHex(form.hex) ? normalizeHex(form.hex) : '#000000'}
                  onChange={(e) => set('hex', e.target.value.toUpperCase())}
                  className="h-9 w-10 shrink-0 cursor-pointer rounded-md border bg-transparent p-1"
                  aria-label="Pick swatch color"
                />
                <Input id="hex" value={form.hex} onChange={(e) => set('hex', e.target.value)} className="font-mono uppercase" aria-invalid={!isValidHex(form.hex)} />
              </div>
            </Field>
            <Field label="Price (USD / kg)" id="price">
              <Input id="price" type="number" step="0.01" min="0" value={form.price} onChange={(e) => set('price', Number(e.target.value))} className="font-mono" />
            </Field>
            <Field label="Stock (kg)" id="stock">
              <Input id="stock" type="number" min="0" value={form.stockKg} onChange={(e) => set('stockKg', Number(e.target.value))} className="font-mono" />
            </Field>
            <Field label="Reorder point (kg)" id="reorder" className="col-span-2 sm:col-span-1">
              <Input id="reorder" type="number" min="0" value={form.reorderKg} onChange={(e) => set('reorderKg', Number(e.target.value))} className="font-mono" />
            </Field>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!valid}>
              {dye ? 'Save changes' : 'Add material'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, id, className, children }: { label: string; id: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ''}`}>
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      {children}
    </div>
  )
}
