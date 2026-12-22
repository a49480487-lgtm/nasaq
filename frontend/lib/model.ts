import { deltaE2000, hexToLab, linearRgbToHex, linearRgbToLab, type Lab } from './color'

/** Dye concentrations in % on weight of fabric (owf). */
export type Recipe = { yellow: number; red: number; blue: number }

export type ProcessParams = {
  salt: number // g/L
  alkali: number // g/L
  temperature: number // °C
  time: number // min
  liquorRatio: number // 1:x
}

export type Prices = { yellow: number; red: number; blue: number; salt: number; alkali: number } // USD/kg

export type Prediction = { hex: string; lab: Lab; exhaustion: number }

export type Candidate = {
  id: string
  recipe: Recipe
  hex: string
  lab: Lab
  deltaE: number
  cost: number
  /** upper bound on the realised dE00 at the calibrated level (90%) */
  uncertainty: number
  /** probability that the recipe meets the requested tolerance, from the calibration set */
  pPass?: number
  onFront: boolean
  costBreakdown?: Record<string, number>
}

export type RecommendationKind = 'accuracy' | 'balanced' | 'cost'

export type Recommendation = { kind: RecommendationKind; label: string; summary: string; candidate: Candidate }

export const DEFAULT_PROCESS: ProcessParams = {
  salt: 50,
  alkali: 10,
  temperature: 60,
  time: 60,
  liquorRatio: 10,
}

export const MAX_CONCENTRATION = 3 // per dye, = max in the training data

/**
 * Training domain of the synthetic dataset (mirrors models/v1/metrics.json -> domain, which the
 * Model Information page reads live from the API). Used here for client-side extrapolation warnings.
 */
export const TRAINING_DOMAIN = {
  totalConcentration: [0, 9],
  salt: [20, 80],
  alkali: [5, 20],
  temperature: [50, 80],
  time: [30, 90],
  liquorRatio: [6, 20],
} as const

// ---- DEMO ONLY ------------------------------------------------------------------------
// predict / exhaustion / uncertainty below are a toy model used ONLY to seed the demo history
// (lib/sample-data.ts). Real predictions and recommendations come from the FastAPI backend.

// Absorption (K/S per 1% owf) in linear R, G, B bands for the three reactive primaries.
const DYE_KS: Record<keyof Recipe, [number, number, number]> = {
  yellow: [0.03, 0.1, 7.2],
  red: [0.22, 5.6, 2.1],
  blue: [6.2, 1.8, 0.45],
}
const DYE_STRENGTH = 2.8
const SUBSTRATE_KS: [number, number, number] = [0.004, 0.0045, 0.007]

export function exhaustion(p: ProcessParams) {
  const s = 1 - Math.exp(-p.salt / 35)
  const a = 1 - Math.exp(-p.alkali / 10)
  const t = Math.exp(-(((p.temperature - 60) / 22) ** 2))
  const m = 1 - Math.exp(-p.time / 30)
  const l = 1 / (1 + 0.03 * (p.liquorRatio - 8))
  return Math.min(0.97, Math.max(0.2, 0.35 + 0.62 * s * a * t * m * l))
}

export function predict(recipe: Recipe, process: ProcessParams): Prediction {
  const e = exhaustion(process)
  const channel = (i: 0 | 1 | 2) => {
    let ks = SUBSTRATE_KS[i]
    for (const dye of ['yellow', 'red', 'blue'] as const) {
      const c = Math.max(0, recipe[dye]) * e
      const effective = c / (1 + 0.06 * c)
      ks += DYE_STRENGTH * effective * DYE_KS[dye][i]
    }
    return 1 + ks - Math.sqrt(ks * ks + 2 * ks)
  }
  const r = channel(0)
  const g = channel(1)
  const b = channel(2)
  return { hex: linearRgbToHex(r, g, b), lab: linearRgbToLab(r, g, b), exhaustion: e }
}

export function costBreakdown(recipe: Recipe, process: ProcessParams, prices: Prices) {
  const yellow = (recipe.yellow / 100) * prices.yellow
  const red = (recipe.red / 100) * prices.red
  const blue = (recipe.blue / 100) * prices.blue
  const liquorLitresPerKg = process.liquorRatio
  const salt = ((process.salt * liquorLitresPerKg) / 1000) * prices.salt
  const alkali = ((process.alkali * liquorLitresPerKg) / 1000) * prices.alkali
  const dyes = yellow + red + blue
  const chemicals = salt + alkali
  return { yellow, red, blue, salt, alkali, dyes, chemicals, total: dyes + chemicals }
}

export function totalConcentration(r: Recipe) {
  return r.yellow + r.red + r.blue
}

export function domainWarnings(recipe: Recipe, p: ProcessParams): string[] {
  const out: string[] = []
  const check = (value: number, [lo, hi]: readonly [number, number], label: string, unit: string) => {
    if (value < lo || value > hi) out.push(`${label} ${value}${unit} is outside the training range (${lo}–${hi}${unit}).`)
  }
  check(Number(totalConcentration(recipe).toFixed(2)), TRAINING_DOMAIN.totalConcentration, 'Total dye', '%')
  check(p.salt, TRAINING_DOMAIN.salt, 'Salt', ' g/L')
  check(p.alkali, TRAINING_DOMAIN.alkali, 'Alkali', ' g/L')
  check(p.temperature, TRAINING_DOMAIN.temperature, 'Temperature', ' °C')
  check(p.time, TRAINING_DOMAIN.time, 'Dyeing time', ' min')
  check(p.liquorRatio, TRAINING_DOMAIN.liquorRatio, 'Liquor ratio 1:', '')
  return out
}

/** Approximate 1σ prediction uncertainty of ΔE00 from the ensemble spread. */
export function uncertainty(recipe: Recipe, p: ProcessParams) {
  const total = totalConcentration(recipe)
  let u = 0.22 + 0.07 * total
  const nonZero = Object.values(recipe).filter((v) => v > 0.02).length
  if (nonZero === 3) u += 0.08
  if (total < 0.3) u += 0.25
  u += domainWarnings(recipe, p).length * 0.35
  return Number(u.toFixed(2))
}

export type OptimizationResult = {
  candidates: Candidate[]
  front: Candidate[]
  recommendations: Recommendation[]
  target_lab?: Lab
  model?: string
}
