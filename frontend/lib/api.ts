import type { Lab, RGB } from './color'
import type { OptimizationResult, Prices, ProcessParams, Recipe } from './model'

export type PredictResponse = {
  hex: string
  rgb?: RGB
  lab: Lab
  uncertainty: number
  model_version?: string
  data_source?: string
  target_lab?: Lab
  target_rgb?: RGB
  deltaE?: number
}

function authExpired() {
  if (typeof window !== 'undefined' && !location.pathname.startsWith('/login')) location.href = '/login'
}

async function request<T>(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  })
  if (res.status === 401) authExpired()
  if (!res.ok) {
    const j = await res.json().catch(() => null)
    const d = j?.detail ?? j?.error
    const msg = typeof d === 'string' ? d : Array.isArray(d) ? d.map((x: { msg?: string }) => x.msg).join(', ') : null
    throw new Error(msg ?? `Request failed (${res.status})`)
  }
  return res.json()
}

const post = <T,>(url: string, body: unknown, signal?: AbortSignal) => request<T>('POST', url, body, signal)
export const getJson = <T,>(url: string, signal?: AbortSignal) => request<T>('GET', url, undefined, signal)

export const loadState = async <T,>(key: string) => (await getJson<{ value: T | null }>(`/api/state/${key}`)).value
export const saveState = (key: string, value: unknown) => request<{ ok: boolean }>('PUT', `/api/state/${key}`, { value })

export type FabricInput = { stitch_length_mm10: number; yarn_count_ne: number; machine_diameter_in: number; fabric_diameter_in: number }
export type FabricDetails = { fabric_details: string; yarn_process: string; comments: string }
export type FabricResult = {
  model_used: 'base' | 'extended'
  gsm: { value: number; std: number; label_source: string }
  thickness_mm: { value: number; std: number; label_source: string }
  out_of_range: string[]
}
export const apiFabricPredict = (b: FabricInput & { details?: FabricDetails }, signal?: AbortSignal) => post<FabricResult>('/api/fabric/predict', b, signal)

export type RamanPrediction = { label: string; confidence: number; top: { label: string; probability: number }[] }
export type RamanResult = { color_group: RamanPrediction; exposure_week: RamanPrediction }
export const apiRamanClassify = (intensities: number[]) => post<RamanResult>('/api/raman/classify', { intensities })

export type ReachResponse = {
  best_delta_e: number
  closest_hex: string
  closest_lab: Lab
  target_lab: Lab
  recipe: { yellow: number; red: number; blue: number }
}

export const apiReach = (b: { target_hex: string; process: ProcessParams }, signal?: AbortSignal) =>
  post<ReachResponse>('/api/reach', b, signal)

export const apiPredict = (b: { recipe: Recipe; process: ProcessParams; target_hex: string }, signal?: AbortSignal) =>
  post<PredictResponse>('/api/predict', b, signal)

export const apiRecommend = (b: { target_hex: string; process: ProcessParams; max_delta_e: number; prices: Prices }, signal?: AbortSignal) =>
  post<OptimizationResult>('/api/recommend', b, signal)

// ---- Cotton Color Prediction & Reactive Dyes / Formulations DB ----

export type CottonShade = {
  id: string
  level_id: string
  name: string
  name_ar: string
  depth: string
  hex: string
  rgb: RGB
  lab: Lab
  reference_recipe: Recipe
  dye_count: number
}

export type CottonBaseColor = {
  id: string
  name: string
  name_ar: string
  dye_count: number
  swatch_hex: string
  shades: CottonShade[]
}

export type CottonFabricProfile = {
  id: string
  name: string
  name_ar: string
  default_gsm: number
  gsm_range: [number, number]
  liquor_ratio_offset: number
  uptake_factor: number
  notes: string
}

export type CottonPaletteResponse = {
  colors: CottonBaseColor[]
  fabrics: CottonFabricProfile[]
}

export type CottonDyeComponent = {
  slot: string
  code: string
  commercial_name: string
  ci_name: string
  manufacturer: string
  dye_class: string
  hex: string
  pct_owf: number
  share_pct: number
  quantity_g: number
  quantity_kg: number
  cost_per_kg_fabric: number
  batch_cost_usd: number
}

export type CottonProcessRecommendation = {
  shade_depth: string
  fabric_type: string
  fabric_name: string
  fabric_name_ar: string
  gsm: number
  fabric_weight_kg: number
  liquor_ratio: number
  water_liters: number
  salt: number
  salt_kg: number
  alkali: number
  alkali_kg: number
  temperature: number
  time: number
  ph: number
  notes: string
}

export type CottonRecipeAlternative = {
  dye_count: number
  recipe: Recipe
  hex: string
  rgb: RGB
  lab: Lab
  deltaE: number
}

export type CottonRecipePredictResponse = {
  target: { hex: string; rgb: RGB; lab: Lab }
  predicted: { hex: string; rgb: RGB; lab: Lab }
  deltaE: number
  delta_lab: { dL: number; da: number; db: number }
  uncertainty: number
  confidence?: 'High' | 'Medium' | 'Low'
  model_version?: string
  data_source?: string
  dye_count: number
  total_dye_pct_owf: number
  recipe: Recipe
  dyes: CottonDyeComponent[]
  process: CottonProcessRecommendation
  cost: {
    dyes_per_kg: number
    chemicals_per_kg: number
    total_per_kg: number
    batch_total_usd: number
  }
  alternatives: CottonRecipeAlternative[]
}

export type ReactiveDyeShade = {
  label: string
  pct_owf: number
  hex: string
}

export type ReactiveDyeRecord = {
  id: number
  user_id?: number | null
  is_shared?: boolean
  code: string
  commercial_name: string
  manufacturer: string
  ci_name: string
  dye_type: string
  color_family: string
  hex: string
  rgb: RGB
  shades: ReactiveDyeShade[]
  price_usd_kg: number
  max_pct_owf: number
  recommended_temp_c: number
  recommended_ph: number | null
  model_slot: string | null
  model_supported?: boolean
  calibration_source?: string
  has_spectrum?: boolean
  notes: string
  created_at: string
}

export type DyeingRecipeDyeItem = {
  commercial_name: string
  manufacturer: string
  pct_owf: number
  quantity_g: number
}

export type DyeingRecipeRecord = {
  id: number
  code: string
  name: string
  color_family: string
  shade_level: string
  fabric_type: string
  fabric_gsm: number
  fabric_weight_kg: number
  dye_count: number
  dyes: DyeingRecipeDyeItem[]
  liquor_ratio: number
  water_liters: number
  salt_gL: number
  salt_kg: number
  alkali_gL: number
  alkali_kg: number
  temperature_c: number
  time_min: number
  ph: number | null
  target_hex: string
  target_rgb: RGB
  target_lab: Lab
  predicted_hex: string
  predicted_rgb: RGB
  predicted_lab: Lab
  predicted_delta_e: number
  uncertainty?: number | null
  model_version?: string
  data_source?: string
  actual_hex: string | null
  actual_rgb: RGB | null
  actual_lab: Lab | null
  actual_delta_e: number | null
  status: string
  lab_notes: string
  created_at: string
}

export const apiCottonPalette = (signal?: AbortSignal) => getJson<CottonPaletteResponse>('/api/cotton/palette', signal)

export const apiCottonPredictRecipe = (
  body: {
    target_hex?: string
    target_lab?: Lab
    fabric_type: string
    gsm: number
    fabric_weight_kg: number
    max_dyes: number
    tolerance_de?: number
    prices?: Prices
  },
  signal?: AbortSignal,
) => post<CottonRecipePredictResponse>('/api/cotton/predict-recipe', body, signal)

export const apiListReactiveDyes = (signal?: AbortSignal) => getJson<{ dyes: ReactiveDyeRecord[] }>('/api/cotton/dyes', signal)

export const apiCreateReactiveDye = (body: {
  commercial_name: string
  manufacturer: string
  ci_name?: string
  dye_type: string
  color_family: string
  hex: string
  shades: ReactiveDyeShade[]
  price_usd_kg: number
  max_pct_owf: number
  recommended_temp_c: number
  recommended_ph?: number | null
  notes?: string
}) => post<ReactiveDyeRecord>('/api/cotton/dyes', body)

export const apiDeleteReactiveDye = (id: number) => request<{ ok: boolean }>('DELETE', `/api/cotton/dyes/${id}`)

export const apiListDyeingRecipes = (signal?: AbortSignal) => getJson<{ recipes: DyeingRecipeRecord[] }>('/api/cotton/recipes', signal)

export const apiCreateDyeingRecipe = (body: {
  name: string
  color_family: string
  shade_level: string
  fabric_type: string
  fabric_gsm: number
  fabric_weight_kg: number
  dyes: DyeingRecipeDyeItem[]
  liquor_ratio: number
  water_liters?: number
  salt_gL: number
  alkali_gL: number
  temperature_c: number
  time_min: number
  ph?: number | null
  target_hex: string
  target_lab?: Lab
  predicted_hex: string
  predicted_lab?: Lab
  predicted_delta_e?: number
  uncertainty?: number | null
  model_version?: string
  data_source?: string
  actual_hex?: string | null
  actual_lab?: Lab | null
  status?: string
  lab_notes?: string
}) => post<DyeingRecipeRecord>('/api/cotton/recipes', body)

export const apiRecordMeasurement = (
  id: number,
  body: {
    actual_hex?: string | null
    actual_lab?: Lab | null
    ph?: number | null
    instrument?: string
    status?: string
    lab_notes?: string
  },
) => request<DyeingRecipeRecord>('PATCH', `/api/cotton/recipes/${id}/measurement`, body)

export const apiDeleteDyeingRecipe = (id: number) => request<{ ok: boolean }>('DELETE', `/api/cotton/recipes/${id}`)

export type ModelVersionRecord = {
  id: number
  model_key: string
  version: string
  architecture: string
  data_source: string
  metrics: Record<string, unknown>
  is_active: boolean
  created_at: string
}

export type PredictionLogRecord = {
  id: number
  endpoint: string
  input: Record<string, unknown>
  predicted_hex: string
  predicted_lab: Lab
  target_hex: string | null
  delta_e: number | null
  uncertainty: number | null
  model_version: string
  data_source: string
  created_at: string
}

export type LabMeasurementRecord = {
  id: number
  recipe_id: number
  recipe_code: string
  recipe_name: string
  target_hex: string
  predicted_hex: string
  measured_hex: string
  measured_lab: Lab
  delta_e_vs_target: number
  delta_e_vs_predicted: number | null
  measured_ph: number | null
  instrument: string
  operator_notes: string
  created_at: string
}

export type CottonAnalyticsResponse = {
  summary: {
    recipes: number
    predictions: number
    lab_measurements: number
    avg_predicted_delta_e: number | null
    avg_lab_delta_e: number | null
    avg_model_vs_lab_delta_e: number | null
  }
  model_versions: ModelVersionRecord[]
  recent_predictions: PredictionLogRecord[]
  lab_measurements: LabMeasurementRecord[]
}

export const apiCottonAnalytics = (signal?: AbortSignal) => getJson<CottonAnalyticsResponse>('/api/cotton/analytics', signal)
