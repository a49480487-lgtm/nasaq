import type { Metadata } from 'next'
import { AlertTriangle } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageHeader, Pill } from '@/components/shared'
import { ErrorDistributionChart } from '@/components/model/error-distribution-chart'
import { HueAccuracyChart } from '@/components/model/hue-accuracy-chart'
import { FASTAPI_URL } from '@/lib/backend'

export const metadata: Metadata = { title: 'Model Information' }
export const dynamic = 'force-dynamic'

const DOMAIN_LABELS: Record<string, string> = {
  salt: 'Salt (g/L)',
  alkali: 'Alkali (g/L)',
  temperature: 'Temperature (°C)',
  time: 'Time (min)',
  liquorRatio: 'Liquor ratio (1:x)',
  totalConcentration: 'Total dye (% owf)',
}

type Metrics = {
  n: number
  mean_de: number
  p90_de: number
  within_1_de: number
  r2_mean: number
  coverage_2sigma: number
  channels: { channel: string; mae: number; rmse: number; r2: number }[]
  error_distribution: { bin: string; count: number }[]
  hue_accuracy: { family: string; deltaE: number; samples: number }[]
  within_2_de?: number
  calibration?: { nominal: number; empirical: number; median_width: number; p90_width: number; n_cal: number }
  coverage_by_family?: { family: string; n: number; empirical: number; mean_bound: number; mean_de: number }[]
  coverage_curve?: { nominal: number; empirical: number; median_width: number; p90_width: number }[]
  by_illuminant?: Record<string, { mean_de: number; p90_de: number }>
}

type Claim = { key: string; value: number | string; unit: string; source: string; note?: string }

type DataBudget = {
  transfer: { n: number; mean_de: number; median_de: number; max_de: number }
  real_budget: { n_cal: number; mean_coverage: number; p10_coverage: number; p90_coverage: number; median_bound: number }[]
  simulated_budget: { curve: { n_cal: number; mean_coverage: number; p10_coverage: number; p90_coverage: number; median_bound: number }[] }
  min_calibration_points: Record<string, number>
}

type Info = {
  loaded: boolean
  message?: string
  name: string
  version: string
  status: string
  architecture: string
  optimizer: string
  substrate: string
  instrument: string
  trained_on: string
  training_samples: number
  validation_samples: number
  test_samples: number
  ood_samples: number
  ood_definition: string
  baseline_physics_mean_de: { test: number; ood: number }
  metrics: { test: Metrics; ood: Metrics }
  domain: Record<string, [number, number]>
  limitations: { title: string; body: string }[]
  dataset_version?: string
  claims?: { claims: Claim[]; generated_at: string; dataset_version: string }
  data_budget?: DataBudget
}

async function getInfo(): Promise<Info | null> {
  try {
    const res = await fetch(`${FASTAPI_URL}/api/model/info`, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
    return res.ok ? await res.json() : null
  } catch {
    return null
  }
}

function Limitations({ items }: { items: { title: string; body: string }[] }) {
  return (
    <section aria-labelledby="limitations">
      <h2 id="limitations" className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <AlertTriangle className="size-4 text-[oklch(0.55_0.13_65)]" />
        Known limitations
      </h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((l) => (
          <Card key={l.title} className="gap-2 px-5 py-4">
            <h3 className="text-sm font-medium">{l.title}</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">{l.body}</p>
          </Card>
        ))}
      </div>
    </section>
  )
}

export default async function ModelPage() {
  const info = await getInfo()

  if (!info || !info.loaded) {
    return (
      <>
        <PageHeader title="Model information" description="How the shade predictor works, how accurate it is, and where it should not be trusted." />
        <Card className="mb-6 flex-row items-center gap-3 border-dashed px-5 py-4 text-sm">
          <AlertTriangle className="size-4 text-destructive" />
          <span>
            {info?.message ?? 'Backend unavailable.'} Start the API with <code className="font-mono">uvicorn api.main:app --port 8000</code>.
          </span>
        </Card>
        {info?.limitations && <Limitations items={info.limitations} />}
      </>
    )
  }

  const t = info.metrics.test
  const o = info.metrics.ood
  const specs: [string, string][] = [
    ['Architecture', info.architecture],
    ['Optimizer', info.optimizer],
    ['Substrate', info.substrate],
    ['Measurement', info.instrument],
    ['Training set', `${info.training_samples.toLocaleString('en-US')} synthetic dyeings`],
    ['Validation set', `${info.validation_samples.toLocaleString('en-US')} dyeings`],
    ['Test set', `${info.test_samples.toLocaleString('en-US')} held-out dyeings`],
    ['Out-of-distribution set', `${info.ood_samples} dyeings · ${info.ood_definition}`],
    ['Last trained', info.trained_on],
  ]
  const cal = t.calibration
  const metrics = [
    { label: 'Mean ΔE00 (test)', value: t.mean_de.toFixed(2), hint: 'Predicted vs. the simulator, held-out split' },
    { label: 'Within ΔE00 1.0', value: `${(t.within_1_de * 100).toFixed(0)}%`, hint: 'Share of dyeings at or below the usual commercial tolerance' },
    { label: '90% interval, measured coverage', value: cal ? `${(cal.empirical * 100).toFixed(0)}%` : '—', hint: cal ? `Nominal 90%, calibrated on ${cal.n_cal} dyeings` : 'Not calibrated' },
    { label: '90% worst case', value: cal ? `ΔE ≤ ${cal.median_width.toFixed(2)}` : '—', hint: 'Median upper bound for a single prediction' },
  ]

  return (
    <>
      <PageHeader
        title="Model information"
        description="How the shade predictor works, how accurate it is, and where it should not be trusted."
        actions={
          <div className="flex items-center gap-2">
            <Pill tone="warning">{info.status}</Pill>
            <span className="font-mono text-sm">{info.version}</span>
          </div>
        }
      />
      <div className="flex flex-col gap-6">
        <Card className="flex-row items-start gap-3 border-dashed px-5 py-4 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[oklch(0.55_0.13_65)]" />
          <p className="text-muted-foreground">
            <span className="font-medium text-foreground">Synthetic data.</span> All figures on this page measure agreement with a Kubelka–Munk based data
            generator, not with real lab dips. They show that the pipeline works; they are not a claim about factory accuracy.
          </p>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map((m) => (
            <Card key={m.label} className="gap-0 px-5 py-4">
              <p className="text-xs font-medium text-muted-foreground">{m.label}</p>
              <p className="mt-2 font-mono text-2xl font-semibold tracking-tight">{m.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{m.hint}</p>
            </Card>
          ))}
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
          <ErrorDistributionChart data={t.error_distribution} n={t.n} within1={t.within_1_de} />
          <HueAccuracyChart data={t.hue_accuracy} mean={t.mean_de} />
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>{info.name}</CardTitle>
              <CardDescription>Model card</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              <dl className="divide-y text-sm">
                {specs.map(([k, v]) => (
                  <div key={k} className="grid gap-1 py-2.5 first:pt-0 sm:grid-cols-[11rem_1fr]">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <div>
                <h3 className="mb-2 text-sm font-medium">Hybrid vs. physics-only baseline</h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Model</TableHead>
                      <TableHead className="text-right">Test mean ΔE00</TableHead>
                      <TableHead className="text-right">OOD mean ΔE00</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell>Kubelka–Munk only (100% fixation)</TableCell>
                      <TableCell className="text-right font-mono">{info.baseline_physics_mean_de.test.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono">{info.baseline_physics_mean_de.ood.toFixed(2)}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="font-medium">Hybrid (physics + ML residual)</TableCell>
                      <TableCell className="text-right font-mono font-medium">{t.mean_de.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono font-medium">{o.mean_de.toFixed(2)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Per-channel error</CardTitle>
                <CardDescription>CIELAB, test set</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Channel</TableHead>
                      <TableHead className="text-right">MAE</TableHead>
                      <TableHead className="text-right">RMSE</TableHead>
                      <TableHead className="text-right">R²</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {t.channels.map((c) => (
                      <TableRow key={c.channel}>
                        <TableCell className="font-mono font-medium">{c.channel}</TableCell>
                        <TableCell className="text-right font-mono">{c.mae.toFixed(2)}</TableCell>
                        <TableCell className="text-right font-mono">{c.rmse.toFixed(2)}</TableCell>
                        <TableCell className="text-right font-mono">{c.r2.toFixed(3)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Training domain</CardTitle>
                <CardDescription>Inputs outside these ranges trigger warnings</CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="flex flex-col gap-2 text-sm">
                  {Object.entries(info.domain).map(([k, [lo, hi]]) => (
                    <div key={k} className="flex justify-between">
                      <dt className="text-muted-foreground">{DOMAIN_LABELS[k] ?? k}</dt>
                      <dd className="font-mono">
                        {lo} – {hi}
                      </dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          </div>
        </div>

        {cal && (
          <section aria-labelledby="calibration">
            <h2 id="calibration" className="mb-3 text-sm font-semibold">Is the interval honest?</h2>
            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Calibration on held-out dyeings</CardTitle>
                  <CardDescription>
                    A split-conformal interval, checked on dyeings the model never saw. An honest 90% interval covers about 90% of them.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nominal</TableHead>
                        <TableHead className="text-right">Measured coverage</TableHead>
                        <TableHead className="text-right">Median width</TableHead>
                        <TableHead className="text-right">P90 width</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(t.coverage_curve ?? []).map((row) => (
                        <TableRow key={row.nominal}>
                          <TableCell className="font-mono">{Math.round(row.nominal * 100)}%</TableCell>
                          <TableCell className="text-right font-mono">{(row.empirical * 100).toFixed(1)}%</TableCell>
                          <TableCell className="text-right font-mono">ΔE {row.median_width.toFixed(2)}</TableCell>
                          <TableCell className="text-right font-mono">ΔE {row.p90_width.toFixed(2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <p className="mt-3 text-xs text-muted-foreground">
                    The old ensemble band (±2σ) covered {(t.coverage_2sigma * 100).toFixed(0)}% of the same dyeings while claiming 95%. It is kept on the page so
                    the difference is on the record.
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Coverage by shade family</CardTitle>
                  <CardDescription>One number can hide a family that is always wrong. At 90% nominal:</CardDescription>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Family</TableHead>
                        <TableHead className="text-right">Dyeings</TableHead>
                        <TableHead className="text-right">Coverage</TableHead>
                        <TableHead className="text-right">Mean ΔE00</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(t.coverage_by_family ?? []).map((row) => (
                        <TableRow key={row.family}>
                          <TableCell>{row.family}</TableCell>
                          <TableCell className="text-right font-mono">{row.n}</TableCell>
                          <TableCell className="text-right font-mono">{(row.empirical * 100).toFixed(0)}%</TableCell>
                          <TableCell className="text-right font-mono">{row.mean_de.toFixed(2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          </section>
        )}

        {info.data_budget && (
          <section aria-labelledby="budget">
            <h2 id="budget" className="mb-3 text-sm font-semibold">What real dyeings would buy</h2>
            <Card>
              <CardHeader>
                <CardTitle>From simulator to a real lab</CardTitle>
                <CardDescription>
                  Pointed at the 18 real PolyU measurements, the model is off by {info.data_budget.transfer.mean_de.toFixed(1)} ΔE00 on average, not{' '}
                  {t.mean_de.toFixed(2)}. That gap is what a lab would calibrate away, and it shrinks with measured dyeings:
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-6 md:grid-cols-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Real dyeings</TableHead>
                      <TableHead className="text-right">Coverage</TableHead>
                      <TableHead className="text-right">90% bound</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {info.data_budget.real_budget
                      .filter((r) => [5, 8, 10, 12, 15].includes(r.n_cal))
                      .map((r) => (
                        <TableRow key={r.n_cal}>
                          <TableCell className="font-mono">{r.n_cal}</TableCell>
                          <TableCell className="text-right font-mono">
                            {(r.mean_coverage * 100).toFixed(0)}%{' '}
                            <span className="text-muted-foreground">
                              ({(r.p10_coverage * 100).toFixed(0)}–{(r.p90_coverage * 100).toFixed(0)}%)
                            </span>
                          </TableCell>
                          <TableCell className="text-right font-mono">ΔE {r.median_bound.toFixed(1)}</TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
                <div className="text-sm text-muted-foreground">
                  <p>
                    Below about ten measured dyeings the interval is a guess: coverage swings from{' '}
                    {Math.round((info.data_budget.real_budget[0]?.p10_coverage ?? 0) * 100)}% to 100% depending on which dyeings you happen to run.
                  </p>
                  <p className="mt-3">
                    A 90% interval needs at least {info.data_budget.min_calibration_points['90']} calibration dyeings to exist at all, and{' '}
                    {info.data_budget.min_calibration_points['95']} for 95%.
                  </p>
                </div>
              </CardContent>
            </Card>
          </section>
        )}

        {info.claims && (
          <section aria-labelledby="provenance">
            <h2 id="provenance" className="mb-3 text-sm font-semibold">Where every number comes from</h2>
            <Card>
              <CardHeader>
                <CardTitle>Claims and their sources</CardTitle>
                <CardDescription>
                  Generated {info.claims.generated_at.slice(0, 10)} from dataset {info.claims.dataset_version}. Each value is reproducible with the script named
                  beside it.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Claim</TableHead>
                      <TableHead className="text-right">Value</TableHead>
                      <TableHead>Produced by</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {info.claims.claims.map((c) => (
                      <TableRow key={c.key}>
                        <TableCell>
                          <span className="font-mono text-xs">{c.key}</span>
                          {c.note && <span className="block text-xs text-muted-foreground">{c.note}</span>}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {c.value} <span className="text-muted-foreground">{c.unit}</span>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{c.source}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </section>
        )}

        <Limitations items={info.limitations} />
      </div>
    </>
  )
}
