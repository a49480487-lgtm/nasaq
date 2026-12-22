import { deltaE2000, labToHex } from './color'
import {
  DEFAULT_PROCESS,
  costBreakdown,
  predict,
  uncertainty,
  type Prices,
  type ProcessParams,
  type Recipe,
  type RecommendationKind,
} from './model'

export type ModelSlot = 'yellow' | 'red' | 'blue' | 'salt' | 'alkali'

export type Dye = {
  id: string
  name: string
  ciName: string
  category: 'Reactive dye' | 'Auxiliary'
  hex: string
  price: number
  stockKg: number
  reorderKg: number
  supplier: string
  updatedAt: string
  modelSlot?: ModelSlot
}

export type HistoryStatus = 'Approved' | 'Lab trial' | 'Pending' | 'Rejected'

export type HistoryEntry = {
  id: string
  createdAt: string
  customer: string
  shadeName: string
  fabric: string
  targetHex: string
  predictedHex: string
  recipe: Recipe
  process: ProcessParams
  deltaE: number
  cost: number
  uncertainty: number
  strategy: RecommendationKind
  status: HistoryStatus
  operator: string
}

export const INITIAL_DYES: Dye[] = [
  {
    id: 'D-101',
    name: 'Levafix Yellow CA',
    ciName: 'Calibrated on PolyU data (real)',
    category: 'Reactive dye',
    hex: '#F2B705',
    price: 18.4,
    stockKg: 1240,
    reorderKg: 400,
    supplier: 'DyStar (Levafix)',
    updatedAt: '2026-11-18',
    modelSlot: 'yellow',
  },
  {
    id: 'D-102',
    name: 'Levafix Red CA',
    ciName: 'Calibrated on PolyU data (real)',
    category: 'Reactive dye',
    hex: '#C1121F',
    price: 21.6,
    stockKg: 860,
    reorderKg: 400,
    supplier: 'DyStar (Levafix)',
    updatedAt: '2026-11-18',
    modelSlot: 'red',
  },
  {
    id: 'D-103',
    name: 'Levafix Blue CA',
    ciName: 'Calibrated on PolyU data (real)',
    category: 'Reactive dye',
    hex: '#1D3A8A',
    price: 24.9,
    stockKg: 312,
    reorderKg: 400,
    supplier: 'DyStar (Levafix)',
    updatedAt: '2026-11-12',
    modelSlot: 'blue',
  },
  {
    id: 'D-104',
    name: 'Reactive Black B',
    ciName: 'C.I. Reactive Black 5',
    category: 'Reactive dye',
    hex: '#1A1A1F',
    price: 9.8,
    stockKg: 2100,
    reorderKg: 600,
    supplier: 'Jay Chemical',
    updatedAt: '2026-10-29',
  },
  {
    id: 'D-105',
    name: 'Reactive Turquoise G',
    ciName: 'C.I. Reactive Blue 21',
    category: 'Reactive dye',
    hex: '#0098A6',
    price: 27.3,
    stockKg: 145,
    reorderKg: 150,
    supplier: 'Archroma',
    updatedAt: '2026-10-21',
  },
  {
    id: 'D-106',
    name: 'Reactive Orange 3R',
    ciName: 'C.I. Reactive Orange 16',
    category: 'Reactive dye',
    hex: '#E8590C',
    price: 15.2,
    stockKg: 530,
    reorderKg: 200,
    supplier: 'Jay Chemical',
    updatedAt: '2026-11-03',
  },
  {
    id: 'A-201',
    name: 'Glauber Salt (Anhydrous)',
    ciName: 'Sodium sulfate',
    category: 'Auxiliary',
    hex: '#E6E9EF',
    price: 0.14,
    stockKg: 18400,
    reorderKg: 5000,
    supplier: 'Nirma Ltd.',
    updatedAt: '2026-11-15',
    modelSlot: 'salt',
  },
  {
    id: 'A-202',
    name: 'Soda Ash (Light)',
    ciName: 'Sodium carbonate',
    category: 'Auxiliary',
    hex: '#F1F3F6',
    price: 0.36,
    stockKg: 6200,
    reorderKg: 2500,
    supplier: 'Tata Chemicals',
    updatedAt: '2026-11-15',
    modelSlot: 'alkali',
  },
]

export function pricesFromDyes(dyes: Dye[]): Prices {
  const get = (slot: ModelSlot, fallback: number) => dyes.find((d) => d.modelSlot === slot)?.price ?? fallback
  return {
    yellow: get('yellow', 18),
    red: get('red', 21),
    blue: get('blue', 25),
    salt: get('salt', 0.14),
    alkali: get('alkali', 0.36),
  }
}

const SEED_PRICES = pricesFromDyes(INITIAL_DYES)

type HistorySeed = {
  id: string
  createdAt: string
  customer: string
  shadeName: string
  fabric: string
  recipe: Recipe
  process?: Partial<ProcessParams>
  offset: [number, number, number]
  strategy: RecommendationKind
  status: HistoryStatus
  operator: string
}

const SEEDS: HistorySeed[] = [
  { id: 'REC-2026-0418', createdAt: '2026-11-22T08:42:00', customer: 'Northwind Apparel', shadeName: 'Harbor Navy', fabric: 'Cotton single jersey 180 gsm', recipe: { yellow: 0.42, red: 0.68, blue: 3.1 }, offset: [0.3, -0.2, 0.4], strategy: 'balanced', status: 'Pending', operator: 'A. Mehta' },
  { id: 'REC-2026-0417', createdAt: '2026-11-21T16:10:00', customer: 'Meridian Knits', shadeName: 'Burgundy Reserve', fabric: 'Cotton interlock 220 gsm', recipe: { yellow: 0.35, red: 2.9, blue: 0.62 }, offset: [-0.4, 0.5, 0.2], strategy: 'accuracy', status: 'Lab trial', operator: 'R. Okafor' },
  { id: 'REC-2026-0416', createdAt: '2026-11-21T11:25:00', customer: 'Halden Textiles', shadeName: 'Olive Drab', fabric: 'Cotton twill 240 gsm', recipe: { yellow: 1.6, red: 0.38, blue: 0.55 }, process: { salt: 70, temperature: 62 }, offset: [0.5, 0.3, -0.6], strategy: 'cost', status: 'Approved', operator: 'L. Chen' },
  { id: 'REC-2026-0415', createdAt: '2026-11-20T14:02:00', customer: 'Sora Fashion', shadeName: 'Terracotta', fabric: 'Viscose poplin 120 gsm', recipe: { yellow: 1.1, red: 0.95, blue: 0.08 }, offset: [-0.2, -0.3, 0.3], strategy: 'balanced', status: 'Approved', operator: 'A. Mehta' },
  { id: 'REC-2026-0414', createdAt: '2026-11-20T09:18:00', customer: 'Northwind Apparel', shadeName: 'Deep Teal', fabric: 'Cotton single jersey 180 gsm', recipe: { yellow: 0.72, red: 0.12, blue: 1.75 }, offset: [0.6, 0.8, -0.5], strategy: 'accuracy', status: 'Approved', operator: 'J. Novak' },
  { id: 'REC-2026-0413', createdAt: '2026-11-19T15:47:00', customer: 'Kestrel Uniforms', shadeName: 'Charcoal Melange', fabric: 'Cotton/poly 65/35 drill', recipe: { yellow: 1.05, red: 1.0, blue: 1.45 }, process: { liquorRatio: 8 }, offset: [1.2, -1.4, 1.1], strategy: 'cost', status: 'Rejected', operator: 'R. Okafor' },
  { id: 'REC-2026-0412', createdAt: '2026-11-19T10:05:00', customer: 'Meridian Knits', shadeName: 'Dusty Rose', fabric: 'Cotton rib 1x1 200 gsm', recipe: { yellow: 0.08, red: 0.26, blue: 0.03 }, offset: [-0.3, 0.2, 0.2], strategy: 'balanced', status: 'Approved', operator: 'L. Chen' },
  { id: 'REC-2026-0411', createdAt: '2026-11-18T13:30:00', customer: 'Halden Textiles', shadeName: 'Forest Green', fabric: 'Cotton canvas 280 gsm', recipe: { yellow: 1.5, red: 0.2, blue: 1.6 }, process: { salt: 80, time: 75 }, offset: [0.4, -0.6, 0.5], strategy: 'accuracy', status: 'Approved', operator: 'J. Novak' },
  { id: 'REC-2026-0410', createdAt: '2026-11-17T17:12:00', customer: 'Sora Fashion', shadeName: 'Saffron', fabric: 'Viscose challis 110 gsm', recipe: { yellow: 1.85, red: 0.22, blue: 0 }, offset: [0.2, 0.9, -1.2], strategy: 'cost', status: 'Lab trial', operator: 'A. Mehta' },
  { id: 'REC-2026-0409', createdAt: '2026-11-17T09:40:00', customer: 'Kestrel Uniforms', shadeName: 'Khaki 2', fabric: 'Cotton twill 240 gsm', recipe: { yellow: 0.62, red: 0.24, blue: 0.2 }, offset: [-0.5, 0.2, 0.4], strategy: 'balanced', status: 'Approved', operator: 'R. Okafor' },
  { id: 'REC-2026-0408', createdAt: '2026-11-16T12:55:00', customer: 'Northwind Apparel', shadeName: 'Plum', fabric: 'Cotton single jersey 160 gsm', recipe: { yellow: 0.05, red: 1.7, blue: 1.2 }, offset: [0.9, 1.1, -0.8], strategy: 'cost', status: 'Rejected', operator: 'L. Chen' },
  { id: 'REC-2026-0407', createdAt: '2026-11-15T15:20:00', customer: 'Meridian Knits', shadeName: 'Steel Blue', fabric: 'Cotton interlock 220 gsm', recipe: { yellow: 0.18, red: 0.22, blue: 1.25 }, offset: [-0.2, 0.3, -0.3], strategy: 'accuracy', status: 'Approved', operator: 'J. Novak' },
]

export const INITIAL_HISTORY: HistoryEntry[] = SEEDS.map((s) => {
  const process = { ...DEFAULT_PROCESS, ...s.process }
  const pred = predict(s.recipe, process)
  const targetLab = { L: pred.lab.L + s.offset[0], a: pred.lab.a + s.offset[1], b: pred.lab.b + s.offset[2] }
  return {
    id: s.id,
    createdAt: s.createdAt,
    customer: s.customer,
    shadeName: s.shadeName,
    fabric: s.fabric,
    targetHex: labToHex(targetLab),
    predictedHex: pred.hex,
    recipe: s.recipe,
    process,
    deltaE: Number(deltaE2000(targetLab, pred.lab).toFixed(2)),
    cost: Number(costBreakdown(s.recipe, process, SEED_PRICES).total.toFixed(3)),
    uncertainty: uncertainty(s.recipe, process),
    strategy: s.strategy,
    status: s.status,
    operator: s.operator,
  }
})

export const WEEKLY_TREND = [
  { week: 'W36', recommendations: 61, avgDeltaE: 1.21, firstTimeRight: 78 },
  { week: 'W37', recommendations: 68, avgDeltaE: 1.14, firstTimeRight: 80 },
  { week: 'W38', recommendations: 72, avgDeltaE: 1.09, firstTimeRight: 81 },
  { week: 'W39', recommendations: 70, avgDeltaE: 1.02, firstTimeRight: 83 },
  { week: 'W40', recommendations: 79, avgDeltaE: 0.98, firstTimeRight: 84 },
  { week: 'W41', recommendations: 84, avgDeltaE: 0.93, firstTimeRight: 86 },
  { week: 'W42', recommendations: 81, avgDeltaE: 0.95, firstTimeRight: 85 },
  { week: 'W43', recommendations: 88, avgDeltaE: 0.87, firstTimeRight: 88 },
  { week: 'W44', recommendations: 93, avgDeltaE: 0.82, firstTimeRight: 89 },
  { week: 'W45', recommendations: 97, avgDeltaE: 0.79, firstTimeRight: 90 },
  { week: 'W46', recommendations: 102, avgDeltaE: 0.76, firstTimeRight: 91 },
  { week: 'W47', recommendations: 109, avgDeltaE: 0.72, firstTimeRight: 92 },
]

export const DYE_CONSUMPTION = [
  { month: 'Jun', yellow: 412, red: 368, blue: 521 },
  { month: 'Jul', yellow: 438, red: 391, blue: 547 },
  { month: 'Aug', yellow: 401, red: 352, blue: 512 },
  { month: 'Sep', yellow: 389, red: 337, blue: 488 },
  { month: 'Oct', yellow: 372, red: 318, blue: 462 },
  { month: 'Nov', yellow: 351, red: 301, blue: 437 },
]

export const MODEL_INFO = {
  name: 'TCI Forward Shade Predictor',
  version: 'v2.4.1',
  architecture: 'Gradient-boosted ensemble (5 × LightGBM) + Kubelka–Munk physics prior',
  optimizer: 'Multi-objective pattern search (ΔE00 vs. cost), 700 samples + 10 scalarizations',
  trainedOn: '2026-10-28',
  trainingSamples: 4812,
  validationSamples: 602,
  substrate: '100% cotton & viscose, bleached, reactive exhaust dyeing',
  instrument: 'Datacolor 850 · D65/10° · SCI',
}

export const MODEL_METRICS = [
  { label: 'Mean ΔE00 (validation)', value: '0.71', hint: 'Predicted vs. measured lab dips' },
  { label: 'P90 ΔE00', value: '1.42', hint: '90% of predictions below' },
  { label: 'R² (L*, a*, b*)', value: '0.987', hint: 'Averaged across channels' },
  { label: 'Uncertainty coverage', value: '93.4%', hint: 'Measured ΔE within ±2σ band' },
]

export const ERROR_DISTRIBUTION = [
  { bin: '0–0.25', count: 74 },
  { bin: '0.25–0.5', count: 138 },
  { bin: '0.5–0.75', count: 129 },
  { bin: '0.75–1.0', count: 96 },
  { bin: '1.0–1.25', count: 61 },
  { bin: '1.25–1.5', count: 42 },
  { bin: '1.5–2.0', count: 37 },
  { bin: '2.0–3.0', count: 19 },
  { bin: '>3.0', count: 6 },
]

export const HUE_FAMILY_ACCURACY = [
  { family: 'Navy / Blue', deltaE: 0.62, samples: 1184 },
  { family: 'Red / Burgundy', deltaE: 0.68, samples: 904 },
  { family: 'Yellow / Gold', deltaE: 0.54, samples: 712 },
  { family: 'Green / Olive', deltaE: 0.79, samples: 655 },
  { family: 'Brown / Khaki', deltaE: 0.74, samples: 638 },
  { family: 'Grey / Charcoal', deltaE: 1.12, samples: 433 },
  { family: 'Pastels', deltaE: 0.95, samples: 286 },
]

export const CHANNEL_METRICS = [
  { channel: 'L*', mae: 0.82, rmse: 1.11, r2: 0.993 },
  { channel: 'a*', mae: 0.94, rmse: 1.28, r2: 0.986 },
  { channel: 'b*', mae: 1.07, rmse: 1.46, r2: 0.982 },
]

export const MODEL_LIMITATIONS = [
  {
    title: 'Substrate scope',
    body: 'Trained only on bleached cotton and viscose. Polyester blends, mercerized or optically brightened fabrics are out of distribution and can shift shades by ΔE00 > 2.',
  },
  {
    title: 'Three-dye trichromat',
    body: 'Recipes are restricted to the Yellow 145 / Red 195 / Blue 222 trichromat. Bright turquoise, fluorescent and very saturated violet targets may be unreachable.',
  },
  {
    title: 'Dark & neutral shades',
    body: 'Greys and charcoals show the highest error (mean ΔE00 1.12) due to metamerism and sensitivity to small balance shifts. Always confirm with a lab dip.',
  },
  {
    title: 'Process window',
    body: 'Predictions outside 40–80 °C, 20–90 g/L salt, 5–30 g/L alkali or liquor ratio 1:5–1:15 are extrapolations and carry inflated uncertainty.',
  },
  {
    title: 'Water & machine effects',
    body: 'Water hardness, dye-lot strength variation and machine type (jet vs. winch) are not model inputs. Expect lot-to-lot ΔE00 of 0.3–0.6.',
  },
  {
    title: 'Single illuminant',
    body: 'Optimization uses D65/10° only. Metamerism under TL84 or illuminant A is not evaluated.',
  },
]
