'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Pill } from '@/components/shared'
import { apiFabricPredict, getJson, type FabricDetails, type FabricInput, type FabricResult } from '@/lib/api'

type Info = {
  loaded: boolean
  message?: string
  labels: Record<keyof FabricInput, { label: string; unit: string }>
  domain: Record<keyof FabricInput, [number, number]>
  options?: Record<keyof FabricDetails, string[]>
  option_defaults?: FabricDetails
  gsm: { mae: number; r2: number; within_5pct: number; label_source: string; unseen_combination_cv: { mae: number; r2: number }; extended_unseen_combination_cv?: { mae: number; r2: number }; label_noise_floor_mae: number }
  thickness_mm: { label_source: string }
  train_rows: number
  test_input_overlap_with_train: number
  notes: string[]
}

const KEYS: (keyof FabricInput)[] = ['stitch_length_mm10', 'yarn_count_ne', 'machine_diameter_in', 'fabric_diameter_in']
const DETAIL_LABELS: Record<keyof FabricDetails, string> = { fabric_details: 'Fabric description', yarn_process: 'Yarn type', comments: 'Production note' }

export function FabricWorkspace() {
  const [info, setInfo] = useState<Info | null>(null)
  const [vals, setVals] = useState<Record<keyof FabricInput, string> | null>(null)
  const [result, setResult] = useState<FabricResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [useDetails, setUseDetails] = useState(false)
  const [details, setDetails] = useState<FabricDetails | null>(null)

  useEffect(() => {
    getJson<Info>('/api/fabric/info')
      .then((i) => {
        setInfo(i)
        if (i.option_defaults) setDetails(i.option_defaults)
        if (i.loaded) setVals(Object.fromEntries(KEYS.map((k) => [k, String(Math.round(((i.domain[k][0] + i.domain[k][1]) / 2) * 10) / 10)])) as Record<keyof FabricInput, string>)
      })
      .catch((e) => setError(e.message))
  }, [])

  useEffect(() => {
    if (!vals) return
    const nums = Object.fromEntries(KEYS.map((k) => [k, Number(vals[k])])) as FabricInput
    if (KEYS.some((k) => !Number.isFinite(nums[k]) || vals[k].trim() === '')) return
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      apiFabricPredict(useDetails && details ? { ...nums, details } : nums, ctrl.signal)
        .then((r) => (setResult(r), setError(null)))
        .catch((e) => e?.name !== 'AbortError' && setError(e.message))
    }, 400)
    return () => (clearTimeout(t), ctrl.abort())
  }, [vals, useDetails, details])

  if (error && !info) return <p role="alert" className="text-sm text-destructive">{error}</p>
  if (!info) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>
  if (!info.loaded) return <p role="alert" className="text-sm text-destructive">{info.message}</p>

  return (
    <div className="grid gap-6 xl:grid-cols-[22rem_1fr]">
      <Card>
        <CardHeader>
          <CardTitle>Knitting parameters</CardTitle>
          <CardDescription>100% cotton single jersey (the data the models were trained on)</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {KEYS.map((k) => (
            <div key={k} className="flex flex-col gap-1.5">
              <Label htmlFor={k}>
                {info.labels[k].label} <span className="font-normal text-muted-foreground">({info.labels[k].unit})</span>
              </Label>
              <Input
                id={k}
                type="number"
                inputMode="decimal"
                step="any"
                value={vals?.[k] ?? ''}
                onChange={(e) => setVals((v) => (v ? { ...v, [k]: e.target.value } : v))}
                className="font-mono"
              />
              <p className="text-xs text-muted-foreground">
                Typical range in the data: {info.domain[k][0].toFixed(1)} – {info.domain[k][1].toFixed(1)}
              </p>
            </div>
          ))}
          {info.options && details && (
            <div className="flex flex-col gap-3 border-t pt-4">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={useDetails} onChange={(e) => setUseDetails(e.target.checked)} className="mt-1 size-4 accent-[var(--teal)]" />
                <span>
                  <span className="font-medium">Add fabric details</span>
                  <span className="block text-xs text-muted-foreground">
                    More accurate GSM
                    {info.gsm.extended_unseen_combination_cv && ` (error ${info.gsm.unseen_combination_cv.mae.toFixed(1)} → ${info.gsm.extended_unseen_combination_cv.mae.toFixed(1)} g/m² on unseen combinations)`}
                  </span>
                </span>
              </label>
              {useDetails &&
                (Object.keys(DETAIL_LABELS) as (keyof FabricDetails)[]).map((k) => (
                  <div key={k} className="flex flex-col gap-1.5">
                    <Label htmlFor={k}>{DETAIL_LABELS[k]}</Label>
                    <select
                      id={k}
                      value={details[k]}
                      onChange={(e) => setDetails({ ...details, [k]: e.target.value })}
                      className="h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {info.options![k].map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-6">
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {result && result.out_of_range.length > 0 && (
          <Card className="flex-row items-start gap-3 border-warning/40 px-4 py-3 text-sm" role="status">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[oklch(0.55_0.13_65)]" aria-hidden="true" />
            <p>
              Outside the range where most training data lies:{' '}
              <span className="font-medium">{result.out_of_range.map((k) => info.labels[k as keyof FabricInput].label).join(', ')}</span>. The prediction is an
              extrapolation and less reliable.
            </p>
          </Card>
        )}
        <div className="grid gap-4 sm:grid-cols-2" aria-live="polite">
          <Card className="gap-1 px-5 py-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-muted-foreground">Weight (GSM)</p>
              <span className="flex gap-1"><Pill tone="success">Real labels</Pill><Pill tone="neutral">{result?.model_used === 'extended' ? 'Extended model' : 'Base model'}</Pill></span>
            </div>
            <p className="font-mono text-4xl font-semibold tracking-tight">{result ? result.gsm.value.toFixed(1) : '—'}</p>
            <p className="text-xs text-muted-foreground">g/m² · ensemble spread ± {result ? result.gsm.std.toFixed(2) : '—'}</p>
          </Card>
          <Card className="gap-1 px-5 py-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-muted-foreground">Thickness</p>
              <Pill tone="warning">Synthetic labels</Pill>
            </div>
            <p className="font-mono text-4xl font-semibold tracking-tight">{result ? result.thickness_mm.value.toFixed(2) : '—'}</p>
            <p className="text-xs text-muted-foreground">mm · ensemble spread ± {result ? result.thickness_mm.std.toFixed(3) : '—'}</p>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>How reliable is this?</CardTitle>
            <CardDescription>Trained on {info.train_rows.toLocaleString('en-US')} real knitting records</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">GSM error on test set (MAE)</dt><dd className="font-mono">{info.gsm.mae.toFixed(2)} g/m²</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">GSM R² on test set</dt><dd className="font-mono">{info.gsm.r2.toFixed(3)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Unseen combinations (MAE)</dt><dd className="font-mono">{info.gsm.unseen_combination_cv.mae.toFixed(2)} g/m²</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Unseen combinations (R²)</dt><dd className="font-mono">{info.gsm.unseen_combination_cv.r2.toFixed(3)}</dd></div>
              {info.gsm.extended_unseen_combination_cv && (
                <>
                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">With fabric details (MAE)</dt><dd className="font-mono">{info.gsm.extended_unseen_combination_cv.mae.toFixed(2)} g/m²</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">With fabric details (R²)</dt><dd className="font-mono">{info.gsm.extended_unseen_combination_cv.r2.toFixed(3)}</dd></div>
                </>
              )}
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Noise floor (identical inputs)</dt><dd className="font-mono">{info.gsm.label_noise_floor_mae.toFixed(2)} g/m²</dd></div>
            </dl>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>{Math.round(info.test_input_overlap_with_train * 100)}% of the test inputs also appear in training, so the "unseen combinations" row is the fairer estimate.</li>
              <li>Thickness labels are <span className="font-medium text-foreground">synthetic</span> (a packing-density formula): the data has no measured thickness. Treat that value as an estimate until real measurements replace it.</li>
              {info.notes.map((n) => <li key={n}>{n}</li>)}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
