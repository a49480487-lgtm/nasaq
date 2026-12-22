'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, Upload, Wand2 } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Pill } from '@/components/shared'
import { apiRamanClassify, getJson, type RamanPrediction, type RamanResult } from '@/lib/api'

type Info = {
  loaded: boolean
  message?: string
  n_points: number
  shift_range_cm1: [number, number]
  split: string
  caveats: string[]
  tasks: Record<'color_group' | 'exposure_week', { chosen_model: string; test_accuracy: number; test_macro_f1: number; chance_level: number; n_test: number }>
}
type Sample = { shifts: number[]; intensities: number[]; true: { color_group: string; exposure_week: string } }

const TASK_LABEL = { color_group: 'Dye colour group', exposure_week: 'Exposure week' } as const

/** Accepts one intensity per line, or "shift, intensity" per line (separated by comma, semicolon, tab or space). */
function parseSpectrum(text: string): number[] {
  const rows = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const out: number[] = []
  for (const row of rows) {
    const cells = row.split(/[,;\t ]+/).map(Number)
    if (cells.some((c) => Number.isNaN(c))) {
      if (!out.length) continue // header line
      throw new Error('The file contains a non-numeric line.')
    }
    out.push(cells[cells.length - 1])
  }
  return out
}

function PredictionCard({ title, p, truth }: { title: string; p: RamanPrediction; truth?: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>Top predictions with model probability</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <p className="text-2xl font-semibold">{p.label}</p>
          <p className="font-mono text-sm text-muted-foreground">{Math.round(p.confidence * 100)}%</p>
        </div>
        <ul className="flex flex-col gap-1.5">
          {p.top.map((t) => (
            <li key={t.label} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-2 text-xs">
              <span className="truncate">{t.label}</span>
              <span className="h-2 rounded-full bg-muted" aria-hidden="true"><span className="block h-2 rounded-full bg-teal" style={{ width: `${t.probability * 100}%` }} /></span>
              <span className="text-right font-mono">{Math.round(t.probability * 100)}%</span>
            </li>
          ))}
        </ul>
        {truth !== undefined && (
          <p className="text-xs">
            True label: <span className="font-medium">{truth}</span>{' '}
            <Pill tone={truth === p.label ? 'success' : 'destructive'}>{truth === p.label ? 'Correct' : 'Wrong'}</Pill>
          </p>
        )}
      </CardContent>
    </Card>
  )
}

export function RamanWorkspace() {
  const [info, setInfo] = useState<Info | null>(null)
  const [spec, setSpec] = useState<{ x: number[]; y: number[]; name: string } | null>(null)
  const [truth, setTruth] = useState<Sample['true'] | undefined>()
  const [result, setResult] = useState<RamanResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    getJson<Info>('/api/raman/info').then(setInfo).catch((e) => setError(e.message))
  }, [])

  async function classify(x: number[], y: number[], name: string, t?: Sample['true']) {
    setBusy(true); setError(null); setResult(null); setSpec({ x, y, name }); setTruth(t)
    try {
      setResult(await apiRamanClassify(y))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Classification failed')
    } finally {
      setBusy(false)
    }
  }

  async function loadSample() {
    setBusy(true); setError(null)
    try {
      const s = await getJson<Sample>('/api/raman/sample')
      await classify(s.shifts, s.intensities, 'Held-out sample spectrum', s.true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load a sample'); setBusy(false)
    }
  }

  async function onFile(f?: File) {
    if (!f || !info) return
    try {
      const y = parseSpectrum(await f.text())
      if (y.length !== info.n_points) throw new Error(`Expected ${info.n_points} values (${info.shift_range_cm1[0]}–${info.shift_range_cm1[1]} cm⁻¹, step 1), the file has ${y.length}.`)
      const x = Array.from({ length: y.length }, (_, i) => info.shift_range_cm1[0] + i)
      await classify(x, y, f.name)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read the file')
    } finally {
      if (file.current) file.current.value = ''
    }
  }

  if (info && !info.loaded) return <p role="alert" className="text-sm text-destructive">{info.message}</p>

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Spectrum</CardTitle>
          <CardDescription>
            {info ? `${info.n_points} points, ${info.shift_range_cm1[0]}–${info.shift_range_cm1[1]} cm⁻¹, one value per cm⁻¹` : 'Loading…'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={loadSample} disabled={busy || !info}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Wand2 className="size-4" aria-hidden="true" />}
              Load a sample spectrum
            </Button>
            <Button type="button" variant="outline" onClick={() => file.current?.click()} disabled={busy || !info}>
              <Upload className="size-4" aria-hidden="true" /> Upload CSV / TXT
            </Button>
            <input ref={file} type="file" accept=".csv,.txt,text/plain,text/csv" className="sr-only" aria-label="Upload a spectrum file" onChange={(e) => onFile(e.target.files?.[0])} />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {spec ? (
            <div role="img" aria-label={`Raman spectrum, ${spec.name}`} className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={spec.x.map((x, i) => ({ x, y: spec.y[i] }))} margin={{ left: 0, right: 8, top: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="x" type="number" domain={['dataMin', 'dataMax']} tick={{ fontSize: 11 }} label={{ value: 'Raman shift (cm⁻¹)', position: 'insideBottom', offset: -2, fontSize: 11 }} height={36} />
                  <YAxis tick={{ fontSize: 11 }} width={48} />
                  <Tooltip formatter={(v) => [Number(v).toFixed(3), 'Intensity']} labelFormatter={(l) => `${l} cm⁻¹`} />
                  <Line type="monotone" dataKey="y" stroke="var(--teal)" dot={false} strokeWidth={1.5} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Load a sample or upload your own spectrum to classify it. A file can hold one intensity per line, or "shift, intensity" per line.</p>
          )}
        </CardContent>
      </Card>

      {result && (
        <div className="grid gap-6 lg:grid-cols-2" aria-live="polite">
          <PredictionCard title={TASK_LABEL.color_group} p={result.color_group} truth={truth?.color_group} />
          <PredictionCard title={TASK_LABEL.exposure_week} p={result.exposure_week} truth={truth?.exposure_week} />
        </div>
      )}

      {info?.loaded && (
        <Card>
          <CardHeader>
            <CardTitle>Model quality</CardTitle>
            <CardDescription>{info.split}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <dl className="grid gap-4 sm:grid-cols-2">
              {(Object.keys(info.tasks) as (keyof typeof info.tasks)[]).map((k) => {
                const t = info.tasks[k]
                return (
                  <div key={k} className="rounded-lg border p-3">
                    <dt className="font-medium">{TASK_LABEL[k]}</dt>
                    <dd className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 text-muted-foreground">
                      <span>Accuracy (held-out test)</span><span className="text-right font-mono text-foreground">{(t.test_accuracy * 100).toFixed(1)}%</span>
                      {t.cv_accuracy ? (
                        <>
                          <span>Accuracy (5-fold CV)</span>
                          <span className="text-right font-mono">{(t.cv_accuracy * 100).toFixed(1)}%</span>
                        </>
                      ) : null}
                      <span>Macro-F1</span><span className="text-right font-mono text-foreground">{t.test_macro_f1.toFixed(3)}</span>
                      <span>Random guess</span><span className="text-right font-mono">{(t.chance_level * 100).toFixed(0)}%</span>
                      <span>Classifier</span><span className="text-right font-mono">{t.chosen_model}</span>
                    </dd>
                  </div>
                )
              })}
            </dl>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">{info.caveats.map((c) => <li key={c}>{c}</li>)}</ul>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
