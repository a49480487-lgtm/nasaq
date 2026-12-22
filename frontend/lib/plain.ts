/** Plain-language readings of the numbers, in both languages, so nobody needs the notation. */

export type Lang = 'en' | 'ar'

export type Plain = { headline: string; verdict: string; tone: 'success' | 'warning' | 'destructive' }

const WORDS = {
  en: {
    diff: (v: string) => `expected colour difference ${v}`,
    none: 'no estimate yet',
    run: 'Run the steps to see a prediction',
    close: 'Close enough to try a lab dip',
    borderline: 'Borderline: check it in the lab before bulk',
    far: 'Too far from the target to dye as it stands',
    chanceHigh: (p: number) => `about ${p} in 100 lab dips should pass`,
    chanceMid: (p: number) => `only about ${p} in 100 lab dips are likely to pass`,
    chanceLow: (p: number) => `unlikely to pass: about ${p} in 100 would`,
    chanceNone: 'no dyeing in this range reached the tolerance',
    noChance: 'no confidence figure for this one',
  },
  ar: {
    diff: (v: string) => `الفرق اللوني المتوقع ${v}`,
    none: 'لا يوجد تقدير بعد',
    run: 'أكمل الخطوات لترى التقدير',
    close: 'قريب بما يكفي لتجربة عينة معمل',
    borderline: 'على الحد: افحصه في المعمل قبل الإنتاج',
    far: 'بعيد عن الهدف درجةً تمنع الصبغ كما هو',
    chanceHigh: (p: number) => `نحو ${p} من كل 100 عينة معمل يُتوقع نجاحها`,
    chanceMid: (p: number) => `نحو ${p} فقط من كل 100 عينة معمل يُتوقع نجاحها`,
    chanceLow: (p: number) => `احتمال ضعيف: نحو ${p} من كل 100`,
    chanceNone: 'لا توجد صبغة في هذا النطاق بلغت السماحية',
    noChance: 'لا يوجد رقم ثقة لهذا الخيار',
  },
} as const

/** Turn a predicted colour difference into what it means in the works. */
export function plainDelta(de: number | null | undefined, lang: Lang = 'en'): Plain {
  const w = WORDS[lang]
  if (de == null || Number.isNaN(de)) return { headline: w.none, verdict: w.run, tone: 'warning' }
  const value = de.toFixed(de < 1 ? 2 : 1)
  if (de <= 1) return { headline: w.diff(value), verdict: w.close, tone: 'success' }
  if (de <= 2) return { headline: w.diff(value), verdict: w.borderline, tone: 'warning' }
  return { headline: w.diff(value), verdict: w.far, tone: 'destructive' }
}

export function plainChance(p: number | null | undefined, lang: Lang = 'en'): string {
  const w = WORDS[lang]
  if (p == null || Number.isNaN(p)) return w.noChance
  const pct = Math.round(p * 100)
  if (p >= 0.9) return w.chanceHigh(pct)
  if (p >= 0.5) return w.chanceMid(pct)
  if (p > 0) return w.chanceLow(pct)
  return w.chanceNone
}

/** The role of each recommendation, in words rather than model names. */
export const ROLE: Record<Lang, Record<string, string>> = {
  en: {
    accuracy: 'Closest to your colour',
    balanced: 'Best balance of colour and cost',
    cost: 'Cheapest option',
  },
  ar: {
    accuracy: 'الأقرب إلى لونك',
    balanced: 'أفضل توازن بين اللون والتكلفة',
    cost: 'الأرخص',
  },
}
