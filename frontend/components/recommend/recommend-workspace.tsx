'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Loader2, RotateCcw, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PageHeader, DeltaEPill, usd } from '@/components/shared'
import { useStore } from '@/components/store-provider'
import { TargetColorPanel } from './target-color-panel'
import { ProcessPanel } from './process-panel'
import { DyeInputsPanel } from './dye-inputs-panel'
import { ColorComparison } from './color-comparison'
import { RecommendationCards } from './recommendation-cards'
import { ParetoChart } from './pareto-chart'
import { FormulationDetail } from './formulation-detail'
import { hexToLab, type Lab } from '@/lib/color'
import { apiPredict, apiRecommend, type PredictResponse } from '@/lib/api'
import { DEFAULT_PROCESS, costBreakdown, type OptimizationResult, type ProcessParams, type Recipe } from '@/lib/model'

type RunInput = { targetHex: string; process: ProcessParams; maxDeltaE: number }

const INITIAL_TARGET = '#B05A3C' // terracotta: reachable with the real Levafix Y/R/B (navy is not, see Dye gamut)

export function RecommendWorkspace() {
  const { prices, addHistory, history } = useStore()
  const [targetHex, setTargetHex] = useState(INITIAL_TARGET)
  const [process, setProcess] = useState<ProcessParams>(DEFAULT_PROCESS)
  const [maxDeltaE, setMaxDeltaE] = useState(1)
  const [manual, setManual] = useState<Recipe>({ yellow: 1.3, red: 1.2, blue: 0.2 })
  const [run, setRun] = useState<RunInput>({ targetHex: INITIAL_TARGET, process: DEFAULT_PROCESS, maxDeltaE: 1 })
  const [running, setRunning] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())

  const [result, setResult] = useState<OptimizationResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [manualPred, setManualPred] = useState<PredictResponse | null>(null)
  const [manualLoading, setManualLoading] = useState(false)
  const [manualError, setManualError] = useState<string | null>(null)
  const [manualRetryTick, setManualRetryTick] = useState(0)
  const runId = useRef(0)
  const predSeq = useRef(0)

  // ---- real backend: recommendations (FastAPI /api/recommend) ----
  const runOptimization = useCallback(async () => {
    const id = ++runId.current
    setRunning(true)
    setError(null)
    try {
      const res = await apiRecommend({ target_hex: targetHex, process, max_delta_e: maxDeltaE, prices })
      if (id !== runId.current) return
      setResult(res)
      setRun({ targetHex, process, maxDeltaE })
      setSelectedId(null)
    } catch (e) {
      if (id === runId.current) setError(e instanceof Error ? e.message : 'Recommendation failed')
    } finally {
      if (id === runId.current) setRunning(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetHex, process, maxDeltaE, prices])

  useEffect(() => {
    runOptimization()
    // first run on mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- real backend: live forward prediction for the manual recipe (debounced, race-safe) ----
  const manualKey = `${manual.yellow}|${manual.red}|${manual.blue}|${process.salt}|${process.alkali}|${process.temperature}|${process.time}|${process.liquorRatio}|${targetHex}|${manualRetryTick}`
  useEffect(() => {
    const seq = ++predSeq.current
    const ctrl = new AbortController()
    setManualLoading(true)
    setManualError(null)
    const t = setTimeout(() => {
      apiPredict({ recipe: manual, process, target_hex: targetHex }, ctrl.signal)
        .then((r) => {
          if (seq !== predSeq.current) return
          setManualPred(r)
          setManualError(null)
          setManualLoading(false)
        })
        .catch((e) => {
          if (e?.name === 'AbortError' || seq !== predSeq.current) return
          setManualPred(null) // Never show a stale prediction as if it were the new result
          setManualError(e instanceof Error ? e.message : 'Prediction failed')
          setManualLoading(false)
        })
    }, 180)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manualKey])

  const selected = result
    ? (result.candidates.find((c) => c.id === selectedId) ??
      result.recommendations.find((r) => r.kind === 'balanced')?.candidate ??
      result.recommendations[0].candidate)
    : null

  const targetLab: Lab = manualPred?.target_lab ?? hexToLab(targetHex)
  const manualCost = costBreakdown(manual, process, prices).total

  const stale = run.targetHex !== targetHex || run.maxDeltaE !== maxDeltaE || JSON.stringify(run.process) !== JSON.stringify(process)

  const saveSelected = () => {
    if (!result || !selected) return
    const rec = result.recommendations.find((r) => r.candidate.id === selected.id)
    const nextNum = 419 + history.length - 12
    addHistory({
      id: `REC-2026-${String(nextNum).padStart(4, '0')}`,
      createdAt: new Date().toISOString(),
      customer: 'Internal development',
      shadeName: `Custom ${run.targetHex}`,
      fabric: 'Cotton single jersey 180 gsm',
      targetHex: run.targetHex,
      predictedHex: selected.hex,
      recipe: selected.recipe,
      process: run.process,
      deltaE: Number(selected.deltaE.toFixed(2)),
      cost: Number(selected.cost.toFixed(3)),
      uncertainty: selected.uncertainty,
      strategy: rec?.kind ?? 'balanced',
      status: 'Pending',
      operator: 'A. Mehta',
    })
    setSavedIds((s) => new Set(s).add(`${run.targetHex}-${selected.id}`))
  }

  return (
    <>
      <PageHeader
        title="Color recommendation"
        description="Define a target shade and process window. The optimizer searches the Yellow/Red/Blue trichromat for recipes that trade off ΔE00 against cost."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setTargetHex(INITIAL_TARGET)
                setProcess(DEFAULT_PROCESS)
                setMaxDeltaE(1)
              }}
            >
              <RotateCcw data-icon="inline-start" />
              Reset
            </Button>
            <Button onClick={() => runOptimization()} disabled={running}>
              {running ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Sparkles data-icon="inline-start" />}
              {running ? 'Optimizing…' : stale ? 'Run optimization' : 'Re-run'}
            </Button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <TargetColorPanel value={targetHex} onChange={setTargetHex} process={process} maxDeltaE={maxDeltaE} />
          <DyeInputsPanel value={manual} onChange={setManual} />
          <ProcessPanel value={process} onChange={setProcess} maxDeltaE={maxDeltaE} onMaxDeltaEChange={setMaxDeltaE} />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="manual-preview" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 id="manual-preview" className="text-sm font-semibold">
                  Forward prediction · manual recipe
                </h2>
                {manualLoading && (
                  <span className="inline-flex items-center gap-1 text-xs text-teal" aria-live="polite">
                    <Loader2 className="size-3 animate-spin" /> Updating…
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground" dir="ltr">
                <span className="font-mono">
                  {`Y ${manual.yellow.toFixed(2)}% · R ${manual.red.toFixed(2)}% · B ${manual.blue.toFixed(2)}% · ${usd(manualCost)} / kg`}
                </span>
              </p>
            </div>
            {manualError && (
              <Card className="flex-row items-center gap-3 border-destructive/40 px-4 py-3 text-xs text-destructive" role="alert">
                <AlertTriangle className="size-4 shrink-0" />
                <span className="flex-1">{manualError}</span>
                <Button size="sm" variant="outline" onClick={() => setManualRetryTick((v) => v + 1)}>
                  Retry
                </Button>
              </Card>
            )}
            {!manualPred && !manualError && manualLoading && (
              <Card className="px-4 py-8 text-center text-xs text-muted-foreground">
                <Loader2 className="mx-auto mb-2 size-4 animate-spin" />
                Predicting color from current dye concentrations…
              </Card>
            )}
            {manualPred && (
              <div className={manualLoading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
                <ColorComparison
                  targetHex={targetHex}
                  targetLab={targetLab}
                  predictedHex={manualPred.hex}
                  predictedLab={manualPred.lab}
                  deltaE={manualPred.deltaE ?? 0}
                  predictedLabel={manualLoading ? 'Updating…' : 'Predicted'}
                  maxDeltaE={maxDeltaE}
              uncertainty={manualPred.uncertainty}
                />
                {manualPred.data_source && (
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    Source: {manualPred.data_source}
                  </p>
                )}
              </div>
            )}
          </section>

          {stale && !running && (
            <Card className="flex-row items-center gap-3 border-dashed px-4 py-3 text-sm">
              <Sparkles className="size-4 text-teal" />
              <span className="flex-1 text-muted-foreground">Inputs changed since the last run. Re-run to refresh recommendations.</span>
              <Button size="sm" variant="outline" onClick={() => runOptimization()}>
                Run now
              </Button>
            </Card>
          )}

          {error && (
            <Card className="flex-row items-center gap-3 border-destructive/40 px-4 py-3 text-sm">
              <AlertTriangle className="size-4 text-destructive" />
              <span className="flex-1">{error}</span>
              <Button size="sm" variant="outline" onClick={() => runOptimization()}>
                Retry
              </Button>
            </Card>
          )}
          {!result && !error && (
            <Card className="px-4 py-6 text-center text-sm text-muted-foreground">
              <Loader2 className="mx-auto mb-2 size-5 animate-spin" />
              Running optimization on the model…
            </Card>
          )}
          {result && selected && (
          <section aria-labelledby="recs-heading" className={running ? 'pointer-events-none opacity-60 transition-opacity' : 'transition-opacity'}>
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <h2 id="recs-heading" className="text-sm font-semibold">
                Recommended formulations
              </h2>
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                Target <span className="font-mono text-foreground">{run.targetHex}</span> · tolerance <DeltaEPill value={run.maxDeltaE} />
              </p>
            </div>
            <div className="flex flex-col gap-6">
              <RecommendationCards
                recommendations={result.recommendations}
                targetHex={run.targetHex}
                selectedId={selected.id}
                onSelect={setSelectedId}
                maxDeltaE={run.maxDeltaE}
              />
              <ParetoChart
                candidates={result.candidates}
                front={result.front}
                recommendations={result.recommendations}
                selectedId={selected.id}
                onSelect={setSelectedId}
                maxDeltaE={run.maxDeltaE}
              />
              <ColorComparison
                targetHex={run.targetHex}
                targetLab={result.target_lab ?? hexToLab(run.targetHex)}
                predictedHex={selected.hex}
                predictedLab={selected.lab}
                deltaE={selected.deltaE}
                predictedLabel={`Predicted · ${selected.id}`}
                uncertainty={selected.uncertainty}
              />
              <FormulationDetail
                candidate={selected}
                process={run.process}
                prices={prices}
                onLoadIntoInputs={() => setManual(selected.recipe)}
                onSave={saveSelected}
                saved={savedIds.has(`${run.targetHex}-${selected.id}`)}
              />
            </div>
          </section>
          )}
        </div>
      </div>
    </>
  )
}
