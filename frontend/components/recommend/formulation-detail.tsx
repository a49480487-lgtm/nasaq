'use client'

import { useState } from 'react'
import { AlertTriangle, ArrowDownToLine, Save } from 'lucide-react'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Swatch, usd } from '@/components/shared'
import { costBreakdown, domainWarnings, type Candidate, type Prices, type ProcessParams } from '@/lib/model'

export function FormulationDetail({
  candidate,
  process,
  prices,
  onLoadIntoInputs,
  onSave,
  saved,
}: {
  candidate: Candidate
  process: ProcessParams
  prices: Prices
  onLoadIntoInputs: () => void
  onSave: () => void
  saved: boolean
}) {
  const cost = costBreakdown(candidate.recipe, process, prices)
  const warnings = domainWarnings(candidate.recipe, process)
  const [batchKg, setBatchKg] = useState(100)

  const rows = [
    { name: 'Reactive Yellow 145', hex: '#F2B705', dose: `${candidate.recipe.yellow.toFixed(3)} % owf`, batch: (candidate.recipe.yellow / 100) * batchKg, unit: 'kg', cost: cost.yellow },
    { name: 'Reactive Red 195', hex: '#C1121F', dose: `${candidate.recipe.red.toFixed(3)} % owf`, batch: (candidate.recipe.red / 100) * batchKg, unit: 'kg', cost: cost.red },
    { name: 'Reactive Blue 222', hex: '#1D3A8A', dose: `${candidate.recipe.blue.toFixed(3)} % owf`, batch: (candidate.recipe.blue / 100) * batchKg, unit: 'kg', cost: cost.blue },
    { name: 'Glauber salt', hex: '#E6E9EF', dose: `${process.salt} g/L`, batch: (process.salt * process.liquorRatio * batchKg) / 1000, unit: 'kg', cost: cost.salt },
    { name: 'Soda ash', hex: '#F1F3F6', dose: `${process.alkali} g/L`, batch: (process.alkali * process.liquorRatio * batchKg) / 1000, unit: 'kg', cost: cost.alkali },
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Formulation <span className="font-mono text-muted-foreground">{candidate.id}</span>
        </CardTitle>
        <CardDescription>
          Batch sheet for {batchKg} kg fabric · liquor 1:{process.liquorRatio} · {process.temperature} °C for {process.time} min
        </CardDescription>
        <CardAction className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Label htmlFor="batch-kg-input" className="text-xs text-muted-foreground">
              Batch (kg)
            </Label>
            <Input
              id="batch-kg-input"
              type="number"
              min={1}
              max={50000}
              value={batchKg}
              onChange={(e) => setBatchKg(Math.max(1, Number(e.target.value) || 1))}
              className="h-8 w-20 font-mono text-xs"
            />
          </div>
          <Button variant="outline" size="sm" onClick={onLoadIntoInputs}>
            <ArrowDownToLine data-icon="inline-start" />
            Load into inputs
          </Button>
          <Button size="sm" onClick={onSave} disabled={saved}>
            <Save data-icon="inline-start" />
            {saved ? 'Saved' : 'Save to history'}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Component</TableHead>
              <TableHead className="text-right">Dosage</TableHead>
              <TableHead className="text-right">Per batch</TableHead>
              <TableHead className="text-right">Cost / kg fabric</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.name}>
                <TableCell>
                  <span className="flex items-center gap-2">
                    <Swatch hex={r.hex} className="size-3 rounded-sm" label={`${r.name} swatch`} />
                    {r.name}
                  </span>
                </TableCell>
                <TableCell className="text-right font-mono">{r.dose}</TableCell>
                <TableCell className="text-right font-mono">
                  {r.batch.toFixed(2)} {r.unit}
                </TableCell>
                <TableCell className="text-right font-mono">{usd(r.cost)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={3}>
                Total <span className="font-normal text-muted-foreground">· dyes {usd(cost.dyes)} · chemicals {usd(cost.chemicals)}</span>
              </TableCell>
              <TableCell className="text-right font-mono">{usd(cost.total)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
        {warnings.length > 0 && (
          <div role="alert" className="flex gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[oklch(0.55_0.13_65)]" />
            <div>
              <p className="font-medium">Outside model training domain</p>
              <ul className="mt-1 list-disc pl-4 text-xs text-muted-foreground">
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
