'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Droplets, FileDown, Flame, FlaskConical, Loader2, Save, Scale, Sparkles, Thermometer, Timer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DeltaEPill, PageHeader, Pill, Swatch, usd } from '@/components/shared'
import { ColorComparison } from '@/components/recommend/color-comparison'
import { useStore } from '@/components/store-provider'
import {
  apiCottonAnalytics,
  apiCottonPalette,
  apiCottonPredictRecipe,
  apiCreateDyeingRecipe,
  apiListDyeingRecipes,
  apiListReactiveDyes,
  type CottonAnalyticsResponse,
  type CottonBaseColor,
  type CottonFabricProfile,
  type CottonRecipePredictResponse,
  type CottonShade,
  type DyeingRecipeRecord,
  type ReactiveDyeRecord,
} from '@/lib/api'
import { hexToRgb, isValidHex, normalizeHex } from '@/lib/color'
import { exportDyeingReportPdf } from '@/lib/pdf-report'
import { CottonPaletteCard } from './cotton-palette-card'
import { ModelPerformanceTab } from './model-performance-tab'
import { ReactiveDyesDbTab } from './reactive-dyes-db-tab'
import { RecipesDbTab } from './recipes-db-tab'

export function CottonWorkspace() {
  const { prices } = useStore()
  const [tab, setTab] = useState<'predict' | 'dyes' | 'recipes' | 'analytics'>('predict')

  const [colors, setColors] = useState<CottonBaseColor[]>([])
  const [fabrics, setFabrics] = useState<CottonFabricProfile[]>([])
  const [reactiveDyes, setReactiveDyes] = useState<ReactiveDyeRecord[]>([])
  const [recipes, setRecipes] = useState<DyeingRecipeRecord[]>([])
  const [analytics, setAnalytics] = useState<CottonAnalyticsResponse | null>(null)
  const [loadingInit, setLoadingInit] = useState(true)
  const [initError, setInitError] = useState<string | null>(null)

  // User inputs for Cotton Dyeing Prediction
  const [fabricType, setFabricType] = useState('cotton_single_jersey')
  const [gsm, setGsm] = useState(180)
  const [fabricWeightKg, setFabricWeightKg] = useState(100)
  const [maxDyes, setMaxDyes] = useState(3)
  const [targetHex, setTargetHex] = useState('#B05A3C')
  const [hexDraft, setHexDraft] = useState('#B05A3C')
  const [selectedColorName, setSelectedColorName] = useState('Brown')
  const [selectedShadeName, setSelectedShadeName] = useState('Medium')
  const [selectedShadeId, setSelectedShadeId] = useState<string | null>(null)

  // Prediction output
  const [prediction, setPrediction] = useState<CottonRecipePredictResponse | null>(null)
  const [predicting, setPredicting] = useState(false)
  const [predictError, setPredictError] = useState<string | null>(null)
  const [savingRecipe, setSavingRecipe] = useState(false)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  const refreshDb = useCallback(async () => {
    const [dRes, rRes, aRes] = await Promise.all([apiListReactiveDyes(), apiListDyeingRecipes(), apiCottonAnalytics()])
    setReactiveDyes(dRes.dyes)
    setRecipes(rRes.recipes)
    setAnalytics(aRes)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([apiCottonPalette(), apiListReactiveDyes(), apiListDyeingRecipes(), apiCottonAnalytics()])
      .then(([pal, dRes, rRes, aRes]) => {
        if (!active) return
        setColors(pal.colors)
        setFabrics(pal.fabrics)
        setReactiveDyes(dRes.dyes)
        setRecipes(rRes.recipes)
        setAnalytics(aRes)
        if (pal.colors.length > 0) {
          const defaultColor = pal.colors.find((c) => c.id === 'brown') ?? pal.colors[0]
          const defaultShade = defaultColor.shades[3] ?? defaultColor.shades[0]
          setTargetHex(defaultShade.hex)
          setHexDraft(defaultShade.hex)
          setSelectedColorName(defaultColor.name)
          setSelectedShadeName(defaultShade.name)
          setSelectedShadeId(defaultShade.id)
        }
        setLoadingInit(false)
      })
      .catch((e) => {
        if (!active) return
        setInitError(e instanceof Error ? e.message : 'Failed to load Cotton Studio data')
        setLoadingInit(false)
      })
    return () => {
      active = false
    }
  }, [])

  const runPrediction = useCallback(
    async (overrideHex?: string) => {
      const hexToUse = overrideHex ?? targetHex
      if (!isValidHex(hexToUse)) return
      setPredicting(true)
      setPredictError(null)
      setSavedNotice(null)
      try {
        const res = await apiCottonPredictRecipe({
          target_hex: normalizeHex(hexToUse),
          fabric_type: fabricType,
          gsm,
          fabric_weight_kg: fabricWeightKg,
          max_dyes: maxDyes,
          tolerance_de: 1.0,
          prices,
        })
        setPrediction(res)
      } catch (e) {
        setPredictError(e instanceof Error ? e.message : 'Recipe prediction failed')
      } finally {
        setPredicting(false)
      }
    },
    [targetHex, fabricType, gsm, fabricWeightKg, maxDyes, prices],
  )

  useEffect(() => {
    if (!loadingInit && !initError) {
      runPrediction()
    }
    // run automatically when shade or initial load finishes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingInit, selectedShadeId])

  const handleSelectShade = (color: CottonBaseColor, shade: CottonShade) => {
    setSelectedColorName(color.name)
    setSelectedShadeName(shade.name)
    setSelectedShadeId(shade.id)
    setTargetHex(shade.hex)
    setHexDraft(shade.hex)
  }

  const handleFabricChange = (id: string) => {
    setFabricType(id)
    const found = fabrics.find((f) => f.id === id)
    if (found) setGsm(found.default_gsm)
  }

  const handleSaveRecipe = async () => {
    if (!prediction) return
    setSavingRecipe(true)
    try {
      const saved = await apiCreateDyeingRecipe({
        name: `${selectedShadeName} · ${prediction.process.fabric_name}`,
        color_family: selectedColorName,
        shade_level: prediction.process.shade_depth,
        fabric_type: prediction.process.fabric_name,
        fabric_gsm: prediction.process.gsm,
        fabric_weight_kg: prediction.process.fabric_weight_kg,
        dyes: prediction.dyes.map((d) => ({
          commercial_name: d.commercial_name,
          manufacturer: d.manufacturer,
          pct_owf: d.pct_owf,
          quantity_g: d.quantity_g,
        })),
        liquor_ratio: prediction.process.liquor_ratio,
        water_liters: prediction.process.water_liters,
        salt_gL: prediction.process.salt,
        alkali_gL: prediction.process.alkali,
        temperature_c: prediction.process.temperature,
        time_min: prediction.process.time,
        ph: prediction.process.ph,
        target_hex: prediction.target.hex,
        target_lab: prediction.target.lab,
        predicted_hex: prediction.predicted.hex,
        predicted_lab: prediction.predicted.lab,
        predicted_delta_e: prediction.deltaE,
        uncertainty: prediction.uncertainty,
        model_version: prediction.model_version,
        data_source: prediction.data_source,
        status: 'Planned',
        lab_notes: `${prediction.dye_count}-dye AI recipe (${prediction.total_dye_pct_owf}% owf total).`,
      })
      setSavedNotice(`Saved as ${saved.code}`)
      await refreshDb()
    } catch (e) {
      setPredictError(e instanceof Error ? e.message : 'Failed to save recipe')
    } finally {
      setSavingRecipe(false)
    }
  }

  if (loadingInit) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading Cotton Color Studio…
      </div>
    )
  }

  if (initError) {
    return (
      <Card className="flex-row items-center gap-3 border-destructive/40 p-4 text-sm">
        <AlertTriangle className="size-4 text-destructive" />
        <span>{initError}</span>
      </Card>
    )
  }

  const targetRgb = hexToRgb(targetHex)

  return (
    <>
      <PageHeader
        title="Cotton Color Studio"
        description="Predict reactive dye recipes (1, 2, or 3 dyes) across 10 cotton base colors and light-to-dark shades, with automatic dyeing process conditions, CIELAB / RGB / HEX comparison, ΔE2000, and SQLite formulation logging."
        actions={
          <Button onClick={() => runPrediction()} disabled={predicting}>
            {predicting ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Sparkles data-icon="inline-start" />}
            {predicting ? 'Predicting Recipe…' : 'Predict Recipe'}
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="flex flex-col gap-6">
        <TabsList className="w-fit flex-wrap">
          <TabsTrigger value="predict">Color Prediction &amp; Recipe</TabsTrigger>
          <TabsTrigger value="dyes">Reactive Dyes DB ({reactiveDyes.length})</TabsTrigger>
          <TabsTrigger value="recipes">My Formulations ({recipes.length})</TabsTrigger>
          <TabsTrigger value="analytics">Model Performance &amp; Logs</TabsTrigger>
        </TabsList>

        <TabsContent value="predict" className="flex flex-col gap-6">
          {/* 10 Base Cotton Colors & Shades */}
          <CottonPaletteCard
            colors={colors}
            selectedHex={targetHex}
            selectedShadeId={selectedShadeId}
            onSelectShade={handleSelectShade}
          />

          <div className="grid gap-6 xl:grid-cols-[23rem_minmax(0,1fr)]">
            {/* Left Column: User Inputs (Cotton Type, GSM, Weight, Target Color, Max Dyes) */}
            <Card className="h-fit">
              <CardHeader>
                <CardTitle>Cotton Dyeing Inputs</CardTitle>
                <CardDescription>Specify cotton fabric, GSM, batch weight, and target color.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs">Cotton Fabric Type</Label>
                  <Select value={fabricType} onValueChange={(v) => v && handleFabricChange(v)}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {fabrics.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.name} ({f.name_ar})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="cotton-gsm" className="text-xs">Fabric Weight (GSM)</Label>
                    <Input
                      id="cotton-gsm"
                      type="number"
                      min={80}
                      max={500}
                      value={gsm}
                      onChange={(e) => setGsm(Number(e.target.value))}
                      className="font-mono"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="cotton-weight" className="text-xs">Batch Weight (kg)</Label>
                    <Input
                      id="cotton-weight"
                      type="number"
                      min={1}
                      max={50000}
                      step={1}
                      value={fabricWeightKg}
                      onChange={(e) => setFabricWeightKg(Number(e.target.value))}
                      className="font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label className="text-xs">Recipe Complexity (Reactive Dyes)</Label>
                  <Select value={String(maxDyes)} onValueChange={(v) => v && setMaxDyes(Number(v))}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="3">Auto (1, 2, or 3 Dyes)</SelectItem>
                      <SelectItem value="2">Up to 2 Dyes (Single / Binary)</SelectItem>
                      <SelectItem value="1">1 Dye Only (Single Reactive Dye)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="cotton-hex" className="text-xs">Target Shade (HEX / Picker)</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={isValidHex(targetHex) ? normalizeHex(targetHex) : '#B05A3C'}
                      onChange={(e) => {
                        const h = e.target.value.toUpperCase()
                        setTargetHex(h)
                        setHexDraft(h)
                        setSelectedShadeId(null)
                        setSelectedColorName('Custom')
                        setSelectedShadeName(`Custom ${h}`)
                      }}
                      className="h-9 w-11 shrink-0 cursor-pointer rounded-md border bg-transparent p-0.5"
                      aria-label="Pick custom target color"
                    />
                    <Input
                      id="cotton-hex"
                      value={hexDraft}
                      onChange={(e) => {
                        setHexDraft(e.target.value)
                        if (isValidHex(e.target.value)) {
                          const h = normalizeHex(e.target.value)
                          setTargetHex(h)
                          setSelectedShadeId(null)
                          setSelectedColorName('Custom')
                          setSelectedShadeName(`Custom ${h}`)
                        }
                      }}
                      className="font-mono uppercase"
                    />
                  </div>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    Selected: {selectedShadeName} · RGB({targetRgb.r}, {targetRgb.g}, {targetRgb.b})
                  </p>
                </div>

                <Button onClick={() => runPrediction()} disabled={predicting} className="w-full">
                  {predicting ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Sparkles data-icon="inline-start" />}
                  {predicting ? 'Calculating Recipe…' : 'Predict Dyeing Recipe'}
                </Button>
              </CardContent>
            </Card>

            {/* Right Column: Color Comparison + Proposed Dyes + Process Conditions */}
            <div className="flex min-w-0 flex-col gap-6">
              {predictError && (
                <Card className="flex-row items-center gap-3 border-destructive/40 px-4 py-3 text-sm">
                  <AlertTriangle className="size-4 text-destructive" />
                  <span>{predictError}</span>
                </Card>
              )}

              {prediction && (
                <>
                  {/* Side-by-side Target vs Predicted Comparison (HEX, RGB, CIELAB, ΔE2000) */}
                  <ColorComparison
                    targetHex={prediction.target.hex}
                    targetLab={prediction.target.lab}
                    predictedHex={prediction.predicted.hex}
                    predictedLab={prediction.predicted.lab}
                    deltaE={prediction.deltaE}
                    predictedLabel={`Predicted · ${prediction.dye_count} ${prediction.dye_count === 1 ? 'Dye' : 'Dyes'}`}
                    uncertainty={prediction.uncertainty}
                  />

                  {/* Proposed Reactive Dye Recipe & Batch Quantities */}
                  <Card>
                    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                      <div>
                        <CardTitle className="flex items-center gap-2">
                          Proposed Reactive Dye Recipe
                          <Pill tone="teal">{prediction.dye_count}-Dye Combination</Pill>
                        </CardTitle>
                        <CardDescription>
                          Total dye concentration: <strong className="font-mono text-foreground">{prediction.total_dye_pct_owf.toFixed(3)}% owf</strong> · Batch weight:{' '}
                          <strong className="font-mono text-foreground">{prediction.process.fabric_weight_kg} kg</strong> ({prediction.process.fabric_name}, {prediction.process.gsm} GSM)
                        </CardDescription>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {savedNotice && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                            <CheckCircle2 className="size-3.5" /> {savedNotice}
                          </span>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            exportDyeingReportPdf({
                              title: `${selectedShadeName} · ${prediction.process.fabric_name}`,
                              fabricType: prediction.process.fabric_name,
                              fabricGsm: prediction.process.gsm,
                              fabricWeightKg: prediction.process.fabric_weight_kg,
                              shadeDepth: prediction.process.shade_depth,
                              targetHex: prediction.target.hex,
                              targetLab: prediction.target.lab,
                              predictedHex: prediction.predicted.hex,
                              predictedLab: prediction.predicted.lab,
                              predictedDeltaE: prediction.deltaE,
                              uncertainty: prediction.uncertainty,
                              modelVersion: prediction.model_version,
                              dataSource: prediction.data_source,
                              dyes: prediction.dyes.map((d) => ({
                                commercial_name: d.commercial_name,
                                manufacturer: d.manufacturer,
                                pct_owf: d.pct_owf,
                                quantity_g: d.quantity_g,
                              })),
                              waterLiters: prediction.process.water_liters,
                              liquorRatio: prediction.process.liquor_ratio,
                              saltGL: prediction.process.salt,
                              saltKg: prediction.process.salt_kg,
                              alkaliGL: prediction.process.alkali,
                              alkaliKg: prediction.process.alkali_kg,
                              temperatureC: prediction.process.temperature,
                              timeMin: prediction.process.time,
                              ph: prediction.process.ph,
                              notes: prediction.process.notes,
                            })
                          }
                        >
                          <FileDown data-icon="inline-start" />
                          Export PDF
                        </Button>
                        <Button size="sm" onClick={handleSaveRecipe} disabled={savingRecipe}>
                          <Save data-icon="inline-start" />
                          {savingRecipe ? 'Saving…' : 'Save to Formulations DB'}
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                      {prediction.data_source && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs">
                          <span className="text-muted-foreground">
                            <strong className="text-foreground">Data Source:</strong> {prediction.data_source}
                          </span>
                          <div className="flex items-center gap-2">
                            <Pill tone={prediction.confidence === 'High' ? 'success' : prediction.confidence === 'Medium' ? 'warning' : 'destructive'}>
                              Confidence: {prediction.confidence ?? 'Medium'} (±{prediction.uncertainty.toFixed(2)} ΔE)
                            </Pill>
                          </div>
                        </div>
                      )}
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Reactive Dye (Commercial &amp; Mfg)</TableHead>
                            <TableHead className="text-right">% owf</TableHead>
                            <TableHead className="text-right">Recipe Share</TableHead>
                            <TableHead className="text-right">Required Quantity</TableHead>
                            <TableHead className="text-right">Batch Cost</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {prediction.dyes.map((d) => (
                            <TableRow key={d.slot}>
                              <TableCell>
                                <div className="flex items-center gap-2.5">
                                  <Swatch hex={d.hex} className="size-6 rounded" label={d.commercial_name} />
                                  <div>
                                    <p className="font-medium" data-no-translate>{d.commercial_name}</p>
                                    <p className="text-xs text-muted-foreground">
                                      {d.manufacturer} · {d.dye_class}
                                    </p>
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell className="text-right font-mono font-medium">{d.pct_owf.toFixed(3)}%</TableCell>
                              <TableCell className="text-right font-mono text-muted-foreground">{d.share_pct.toFixed(1)}%</TableCell>
                              <TableCell className="text-right font-mono">
                                <strong>{d.quantity_g >= 1000 ? `${d.quantity_kg.toFixed(3)} kg` : `${d.quantity_g.toFixed(1)} g`}</strong>
                              </TableCell>
                              <TableCell className="text-right font-mono">{usd(d.batch_cost_usd, 2)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                        <TableFooter>
                          <TableRow>
                            <TableCell colSpan={4}>
                              Estimated Batch Total <span className="font-normal text-muted-foreground">({usd(prediction.cost.total_per_kg)} / kg fabric, incl. salt &amp; alkali)</span>
                            </TableCell>
                            <TableCell className="text-right font-mono">{usd(prediction.cost.batch_total_usd, 2)}</TableCell>
                          </TableRow>
                        </TableFooter>
                      </Table>

                      {/* 1-Dye / 2-Dye / 3-Dye Alternatives Comparison */}
                      {prediction.alternatives.length > 1 && (
                        <div className="rounded-lg border bg-muted/30 p-3">
                          <p className="mb-2 text-xs font-medium text-muted-foreground">1 / 2 / 3 Reactive Dye Comparison</p>
                          <div className="grid gap-2 sm:grid-cols-3">
                            {prediction.alternatives.map((alt) => (
                              <div
                                key={alt.dye_count}
                                className="flex items-center justify-between gap-2 rounded-md border bg-card px-3 py-2 text-xs"
                              >
                                <div className="flex items-center gap-2">
                                  <Swatch hex={alt.hex} className="size-6 rounded" label={`${alt.dye_count}-dye match`} />
                                  <div>
                                    <p className="font-medium">{alt.dye_count} {alt.dye_count === 1 ? 'Dye' : 'Dyes'}</p>
                                    <p className="font-mono text-[10px] text-muted-foreground">{alt.hex}</p>
                                  </div>
                                </div>
                                <DeltaEPill value={alt.deltaE} />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Recommended Technical Dyeing Process Conditions */}
                  <Card>
                    <CardHeader>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <CardTitle>Recommended Technical Dyeing Conditions</CardTitle>
                          <CardDescription>{prediction.process.notes}</CardDescription>
                        </div>
                        <Pill tone="neutral">{prediction.process.shade_depth} Shade</Pill>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <ProcessMetric
                          icon={Droplets}
                          label="Water & Liquor Ratio"
                          value={`${prediction.process.water_liters.toLocaleString('en-US')} L`}
                          sub={`Liquor Ratio 1:${prediction.process.liquor_ratio}`}
                        />
                        <ProcessMetric
                          icon={Scale}
                          label="Glauber Salt (Na₂SO₄)"
                          value={`${prediction.process.salt_kg.toFixed(2)} kg`}
                          sub={`${prediction.process.salt} g/L bath`}
                        />
                        <ProcessMetric
                          icon={FlaskConical}
                          label="Alkali (Soda Ash)"
                          value={`${prediction.process.alkali_kg.toFixed(2)} kg`}
                          sub={`${prediction.process.alkali} g/L bath`}
                        />
                        <ProcessMetric
                          icon={Thermometer}
                          label="Dyeing Temperature"
                          value={`${prediction.process.temperature} °C`}
                          sub="Exhaustion & fixation"
                        />
                        <ProcessMetric
                          icon={Timer}
                          label="Process Duration"
                          value={`${prediction.process.time} min`}
                          sub="Total fixation cycle"
                        />
                        <ProcessMetric
                          icon={Flame}
                          label="Target Bath pH"
                          value={`pH ${prediction.process.ph.toFixed(1)}`}
                          sub="Optimal alkaline fixation"
                        />
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="dyes">
          <ReactiveDyesDbTab dyes={reactiveDyes} onChanged={refreshDb} />
        </TabsContent>

        <TabsContent value="recipes">
          <RecipesDbTab recipes={recipes} onChanged={refreshDb} />
        </TabsContent>

        <TabsContent value="analytics">
          <ModelPerformanceTab analytics={analytics} />
        </TabsContent>
      </Tabs>
    </>
  )
}

function ProcessMetric({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
  sub: string
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border bg-card/60 p-3">
      <div className="rounded-md bg-accent p-2 text-accent-foreground">
        <Icon className="size-4" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-mono text-base font-semibold tracking-tight">{value}</p>
        <p className="text-[11px] text-muted-foreground">{sub}</p>
      </div>
    </div>
  )
}
