'use client'

import { useMemo, useState } from 'react'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader, Pill, Swatch, usd } from '@/components/shared'
import { useStore } from '@/components/store-provider'
import type { Dye } from '@/lib/sample-data'
import { DyeDialog } from './dye-dialog'

type Filter = 'all' | 'Reactive dye' | 'Auxiliary' | 'low'

export function DyesManager() {
  const { dyes, prices, upsertDye, removeDye } = useStore()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<Dye | null>(null)
  const [open, setOpen] = useState(false)

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return dyes.filter((d) => {
      if (filter === 'low' && d.stockKg >= d.reorderKg) return false
      if (filter !== 'all' && filter !== 'low' && d.category !== filter) return false
      if (!q) return true
      return [d.name, d.ciName, d.supplier, d.id].some((s) => s.toLowerCase().includes(q))
    })
  }, [dyes, query, filter])

  const inventoryValue = dyes.reduce((s, d) => s + d.price * d.stockKg, 0)
  const lowCount = dyes.filter((d) => d.stockKg < d.reorderKg).length

  const openEditor = (dye: Dye | null) => {
    setEditing(dye)
    setOpen(true)
  }

  return (
    <>
      <PageHeader
        title="Dyes & prices"
        description="Price changes on optimizer-linked materials are applied to new recommendations immediately."
        actions={
          <Button onClick={() => openEditor(null)}>
            <Plus data-icon="inline-start" />
            Add material
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Materials" value={String(dyes.length)} />
        <Stat label="Inventory value" value={`$${Math.round(inventoryValue).toLocaleString('en-US')}`} />
        <Stat label="Below reorder point" value={String(lowCount)} tone={lowCount ? 'destructive' : undefined} />
        <Stat
          label="Trichromat price index"
          value={`$${((prices.yellow + prices.red + prices.blue) / 3).toFixed(2)}`}
          hint="Mean USD/kg of Y / R / B"
        />
      </div>

      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-center md:justify-between">
          <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="Reactive dye">Reactive dyes</TabsTrigger>
              <TabsTrigger value="Auxiliary">Auxiliaries</TabsTrigger>
              <TabsTrigger value="low">Low stock</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="relative md:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, C.I. or supplier"
              aria-label="Search materials"
              className="pl-8"
            />
          </div>
        </div>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Material</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead className="text-right">Price / kg</TableHead>
                <TableHead className="text-right">Stock</TableHead>
                <TableHead>Model input</TableHead>
                <TableHead>Updated</TableHead>
                <TableHead className="pr-4 text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((d) => {
                const low = d.stockKg < d.reorderKg
                return (
                  <TableRow key={d.id}>
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-3">
                        <Swatch hex={d.hex} className="size-8 rounded-md" label={`${d.name} swatch`} />
                        <div>
                          <p className="font-medium" data-no-translate>{d.name}</p>
                          <p className="text-xs text-muted-foreground">
                            <span className="font-mono">{d.id}</span> · {d.ciName}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{d.category}</TableCell>
                    <TableCell className="text-muted-foreground" data-no-translate>{d.supplier}</TableCell>
                    <TableCell className="text-right font-mono">{usd(d.price, 2)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        {low && <Pill tone="destructive">Low</Pill>}
                        <span className="font-mono">{d.stockKg.toLocaleString('en-US')} kg</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {d.modelSlot ? <Pill tone="teal">{d.modelSlot}</Pill> : <span className="text-xs text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{d.updatedAt}</TableCell>
                    <TableCell className="pr-4 text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" onClick={() => openEditor(d)} aria-label={`Edit ${d.name}`}>
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => removeDye(d.id)}
                          disabled={!!d.modelSlot}
                          title={d.modelSlot ? 'Linked to the optimizer; cannot be deleted' : undefined}
                          aria-label={`Delete ${d.name}`}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                    No materials match your filters.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <DyeDialog
        key={editing?.id ?? 'new'}
        open={open}
        onOpenChange={setOpen}
        dye={editing}
        nextId={`D-${101 + dyes.length + 20}`}
        onSave={(d) => {
          upsertDye(d)
          setOpen(false)
        }}
      />
    </>
  )
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'destructive' }) {
  return (
    <Card className="gap-0 px-5 py-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className={`mt-2 font-mono text-2xl font-semibold tracking-tight ${tone === 'destructive' ? 'text-destructive' : ''}`}>
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  )
}
