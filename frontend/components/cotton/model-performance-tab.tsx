'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DeltaEPill, Pill, Swatch } from '@/components/shared'
import type { CottonAnalyticsResponse } from '@/lib/api'

export function ModelPerformanceTab({ analytics }: { analytics: CottonAnalyticsResponse | null }) {
  if (!analytics) {
    return (
      <Card className="p-6 text-center text-sm text-muted-foreground">
        No analytics loaded yet.
      </Card>
    )
  }

  const { summary, model_versions, recent_predictions, lab_measurements } = analytics

  return (
    <div className="flex flex-col gap-6">
      {/* KPI Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="My Predictions Logged" value={String(summary.predictions)} hint="Forward + Cotton recipe runs" />
        <MetricCard label="My Saved Formulations" value={String(summary.recipes)} hint="Isolated to your account" />
        <MetricCard
          label="Mean Lab ΔE2000 (vs Target)"
          value={summary.avg_lab_delta_e != null ? summary.avg_lab_delta_e.toFixed(2) : '—'}
          hint={`${summary.lab_measurements} real lab measurements`}
        />
        <MetricCard
          label="Mean Model Error (Pred vs Lab)"
          value={summary.avg_model_vs_lab_delta_e != null ? summary.avg_model_vs_lab_delta_e.toFixed(2) : '—'}
          hint="Real spectrophotometer validation"
        />
      </div>

      {/* Model Versions & Honest Data Sources */}
      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4">
          <CardTitle>Registered AI Models &amp; Data Provenance</CardTitle>
          <CardDescription>
            Every model explicitly declares its training/calibration data source — synthetic labels are never presented as real lab measurements.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Model</TableHead>
                <TableHead>Architecture</TableHead>
                <TableHead>Data Source</TableHead>
                <TableHead className="pr-4 text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {model_versions.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="pl-4">
                    <p className="font-medium">{m.model_key}</p>
                    <p className="font-mono text-xs text-muted-foreground">{m.version}</p>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{m.architecture}</TableCell>
                  <TableCell className="max-w-md text-xs">{m.data_source}</TableCell>
                  <TableCell className="pr-4 text-right">
                    <Pill tone={m.is_active ? 'success' : 'neutral'}>{m.is_active ? 'Active' : 'Archived'}</Pill>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Lab Measurements vs Model Predictions */}
      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4">
          <CardTitle>Real Lab Measurements ({lab_measurements.length})</CardTitle>
          <CardDescription>Spectrophotometer readings recorded on your formulations compared against Target and AI Prediction.</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Recipe</TableHead>
                <TableHead>Target / Pred / Actual</TableHead>
                <TableHead className="text-right">ΔE vs Target</TableHead>
                <TableHead className="text-right">ΔE vs Pred</TableHead>
                <TableHead>Instrument &amp; pH</TableHead>
                <TableHead className="pr-4 text-right">Recorded</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lab_measurements.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="pl-4">
                    <p className="text-xs font-medium">{l.recipe_name}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{l.recipe_code}</p>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <Swatch hex={l.target_hex} className="size-6" label={`Target ${l.target_hex}`} />
                      <Swatch hex={l.predicted_hex} className="size-6" label={`Predicted ${l.predicted_hex}`} />
                      <Swatch hex={l.measured_hex} className="size-6 ring-1 ring-success" label={`Actual ${l.measured_hex}`} />
                    </div>
                  </TableCell>
                  <TableCell className="text-right"><DeltaEPill value={l.delta_e_vs_target} /></TableCell>
                  <TableCell className="text-right">
                    {l.delta_e_vs_predicted != null ? <DeltaEPill value={l.delta_e_vs_predicted} /> : '—'}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {l.instrument} · pH {l.measured_ph?.toFixed(1) ?? '—'}
                  </TableCell>
                  <TableCell className="pr-4 text-right font-mono text-xs text-muted-foreground">
                    {l.created_at.slice(0, 16)}
                  </TableCell>
                </TableRow>
              ))}
              {lab_measurements.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                    No lab measurements logged yet. Use &ldquo;Lab Result&rdquo; on any saved formulation to record spectrophotometer results.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Recent Prediction Logs */}
      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4">
          <CardTitle>Recent Prediction Logs ({recent_predictions.length})</CardTitle>
          <CardDescription>Audit trail of your recent AI forward and cotton recipe predictions.</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Endpoint &amp; Model</TableHead>
                <TableHead>Target → Predicted</TableHead>
                <TableHead className="text-right">ΔE2000</TableHead>
                <TableHead className="text-right">Uncertainty</TableHead>
                <TableHead className="pr-4 text-right">Time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recent_predictions.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="pl-4">
                    <p className="font-mono text-xs">{p.endpoint}</p>
                    <p className="text-[11px] text-muted-foreground">{p.model_version}</p>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {p.target_hex && <Swatch hex={p.target_hex} className="size-5" label={`Target ${p.target_hex}`} />}
                      <Swatch hex={p.predicted_hex} className="size-5" label={`Predicted ${p.predicted_hex}`} />
                      <span className="font-mono text-xs">{p.predicted_hex}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    {p.delta_e != null ? <DeltaEPill value={p.delta_e} /> : '—'}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-muted-foreground">
                    {p.uncertainty != null ? `±${p.uncertainty.toFixed(2)}` : '—'}
                  </TableCell>
                  <TableCell className="pr-4 text-right font-mono text-xs text-muted-foreground">
                    {p.created_at.slice(0, 16)}
                  </TableCell>
                </TableRow>
              ))}
              {recent_predictions.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                    No predictions logged yet. Run a prediction to start tracking performance.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

function MetricCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card className="gap-0 px-5 py-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-2 font-mono text-2xl font-semibold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </Card>
  )
}
