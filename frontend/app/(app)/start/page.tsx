'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Check, ImagePlus, Loader2, Printer, Save } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { InfoHint } from '@/components/ui/info-hint'
import { useLang } from '@/components/lang-provider'
import { useStore } from '@/components/store-provider'
import { apiCreateDyeingRecipe, apiRecommend, apiRecordMeasurement } from '@/lib/api'
import { downloadBatchSheet } from '@/lib/batch-sheet'
import { DEFAULT_PROCESS, type OptimizationResult, type ProcessParams } from '@/lib/model'
import { plainChance, plainDelta, ROLE } from '@/lib/plain'

const PRICES = { yellow: 18.4, red: 21.6, blue: 24.9, salt: 0.14, alkali: 0.36 }

const END_USES = [
  { id: 'apparel', tol: 1.0, en: 'Apparel', ar: 'ملابس', noteEn: 'about 1.0', noteAr: 'نحو 1.0' },
  { id: 'home', tol: 1.5, en: 'Home textiles', ar: 'مفروشات', noteEn: 'about 1.5', noteAr: 'نحو 1.5' },
  { id: 'technical', tol: 2.0, en: 'Technical fabric', ar: 'أقمشة تقنية', noteEn: 'about 2.0', noteAr: 'نحو 2.0' },
]

export default function StartPage() {
  const { t, lang } = useLang()
  const { addHistory } = useStore()
  const [step, setStep] = useState(0)
  const [operation, setOperation] = useState('exhaust')
  const [fabricType, setFabricType] = useState('100% cotton single jersey')
  const [gsm, setGsm] = useState(180)
  const [batchKg, setBatchKg] = useState(25)
  const [hex, setHex] = useState('#B05A3C')
  const [process, setProcess] = useState<ProcessParams>({ ...DEFAULT_PROCESS })
  const [endUse, setEndUse] = useState('apparel')
  const [tolerance, setTolerance] = useState(1)
  const [result, setResult] = useState<OptimizationResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedId, setSavedId] = useState<number | null>(null)
  const [actualHex, setActualHex] = useState('')
  const [actualNote, setActualNote] = useState<string | null>(null)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [scenario, setScenario] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const steps = [
    t('Operation', 'العملية'),
    t('Fabric', 'القماش'),
    t('Target colour', 'اللون الهدف'),
    t('Dyeing conditions', 'ظروف الصباغة'),
    t('Recommendations', 'التوصيات'),
    t('Review and save', 'المراجعة والحفظ'),
  ]

  const chosen = result?.recommendations?.[0]?.candidate
  const plain = plainDelta(chosen?.deltaE, lang)
  const achievable = result ? (result as unknown as { achievable?: boolean }).achievable : undefined
  const roles = ROLE[lang]

  async function runRecommendations() {
    setBusy(true)
    setError(null)
    try {
      const out = await apiRecommend({ target_hex: hex, process, max_delta_e: tolerance, prices: PRICES })
      setResult(out as unknown as OptimizationResult)
      setStep(4)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('The calculation failed. Try again.', 'فشل الحساب. أعد المحاولة.'))
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!chosen) return
    setBusy(true)
    setError(null)
    try {
      const rec = await apiCreateDyeingRecipe({
        name: t('Guided run ', 'تشغيل موجّه ') + new Date().toLocaleDateString(),
        color_family: 'Custom',
        shade_level: 'Medium',
        fabric_type: fabricType,
        fabric_gsm: gsm,
        fabric_weight_kg: batchKg,
        dyes: [
          { commercial_name: 'Yellow 145', manufacturer: 'Demo', pct_owf: chosen.recipe.yellow, quantity_g: chosen.recipe.yellow * batchKg * 10 },
          { commercial_name: 'Red 195', manufacturer: 'Demo', pct_owf: chosen.recipe.red, quantity_g: chosen.recipe.red * batchKg * 10 },
          { commercial_name: 'Blue 222', manufacturer: 'Demo', pct_owf: chosen.recipe.blue, quantity_g: chosen.recipe.blue * batchKg * 10 },
        ],
        liquor_ratio: process.liquorRatio,
        water_liters: batchKg * process.liquorRatio,
        salt_gL: process.salt,
        alkali_gL: process.alkali,
        temperature_c: process.temperature,
        time_min: process.time,
        target_hex: hex,
        predicted_hex: chosen.hex,
        predicted_delta_e: chosen.deltaE,
        uncertainty: chosen.uncertainty,
        status: 'draft',
      })
      setSavedId(rec.id)
      addHistory({
        id: 'S-' + Date.now().toString().slice(-6),
        createdAt: new Date().toISOString(),
        customer: t('Guided run', 'تشغيل موجّه'),
        shadeName: hex.toUpperCase(),
        fabric: fabricType + ' · ' + gsm + ' g/m² · ' + batchKg + ' kg',
        targetHex: hex.toUpperCase(),
        predictedHex: chosen.hex,
        recipe: { yellow: chosen.recipe.yellow, red: chosen.recipe.red, blue: chosen.recipe.blue },
        process: { ...process },
        deltaE: chosen.deltaE,
        cost: chosen.cost,
        uncertainty: chosen.uncertainty,
        strategy: 'accuracy',
        status: 'pending',
        operator: 'you',
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not save the recipe.', 'تعذّر حفظ الوصفة.'))
    } finally {
      setBusy(false)
    }
  }

  async function recordDip() {
    if (!savedId || !/^#[0-9a-fA-F]{6}$/.test(actualHex)) return
    setBusy(true)
    try {
      await apiRecordMeasurement(savedId, { actual_hex: actualHex, instrument: 'lab', status: 'measured' })
      setActualNote(t('Recorded. The dip now sits beside its prediction in History.', 'تم التسجيل. أصبحت العينة بجانب توقعها في السجل.'))
    } catch (e) {
      setActualNote(e instanceof Error ? e.message : t('Could not record the dip.', 'تعذّر تسجيل العينة.'))
    } finally {
      setBusy(false)
    }
  }

  function loadImage(file: File) {
    const url = URL.createObjectURL(file)
    setImageUrl(url)
    const img = new Image()
    img.onload = () => {
      const canvas = canvasRef.current
      if (!canvas) return
      canvas.width = 360
      canvas.height = Math.round((img.height / img.width) * 360)
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
    }
    img.src = url
  }

  function pickFromImage(ev: React.MouseEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = Math.round(((ev.clientX - rect.left) / rect.width) * canvas.width)
    const y = Math.round(((ev.clientY - rect.top) / rect.height) * canvas.height)
    const data = canvas.getContext('2d')?.getImageData(x, y, 1, 1).data
    if (!data) return
    const toHex = (v: number) => v.toString(16).padStart(2, '0')
    setHex(('#' + toHex(data[0]) + toHex(data[1]) + toHex(data[2])).toUpperCase())
  }

  const kg = useMemo(() => {
    if (!chosen) return null
    return {
      yellow: chosen.recipe.yellow * batchKg * 10 / 1000,
      red: chosen.recipe.red * batchKg * 10 / 1000,
      blue: chosen.recipe.blue * batchKg * 10 / 1000,
      salt: process.salt * batchKg * process.liquorRatio / 1000,
      alkali: process.alkali * batchKg * process.liquorRatio / 1000,
    }
  }, [chosen, batchKg, process])


  const SCENARIO = {
    en: {
      title: 'Worked example · order S-4471',
      order: 'Customer order: 25 kg of 180 g/m² cotton single jersey, terracotta #B05A3C, for apparel.',
      steps: [
        'You decide the process. Exhaust dyeing is the only one this model covers, so pick it.',
        'You decide the fabric. The order states 25 kg of 180 g/m² jersey, so those three numbers go in.',
        'You decide the colour. The customer sent a terracotta swatch; type its code or pick it from the photo.',
        'You decide how close the colour must be. Apparel is about 1.0, so keep the apparel chip.',
        'The app answers: three recipes, each with its colour difference in words, its chance of passing, and the kilograms for this batch. A good result is a close verdict with a pass rate near 90 in 100.',
        'You review and save, then record what the lab measures. That is the loop closing.',
      ],
      outTitle: 'Now the same order in a colour the dyes cannot reach',
      out: 'Switch the target to navy #1B2A4A and run it again. The app will not invent a recipe: it says the closest match and how likely it is to pass, and offers the nearest reachable option.',
    },
    ar: {
      title: 'مثال محلول · طلب S-4471',
      order: 'طلب عميل: 25 كجم قماش قطن مفرد بوزن 180 جم/م²، لون طيني #B05A3C، لملابس.',
      steps: [
        'أنت تختار العملية. الصباغة بالاستنزاف هي الوحيدة التي يغطيها النموذج، فاخترها.',
        'أنت تختار القماش. الطلب يحدد 25 كجم و180 جم/م²، فتضع هذه الأرقام.',
        'أنت تختار اللون. العميل أرسل عينة طينية، فاكتب كودها أو خذه من الصورة.',
        'أنت تحدد مدى القرب المطلوب. الملابس نحو 1.0، فاترك خيار الملابس.',
        'يجيبك التطبيق بثلاث وصفات، لكل منها الفرق اللوني بالكلمات، ونسبة النجاح، والكيلوجرامات لهذه الدفعة. النتيجة الجيدة حكم قريب ونسبة نجاح قريبة من 90 من 100.',
        'تراجع وتحفظ، ثم تسجّل ما قاسه المعمل. هكذا تُغلق الحلقة.',
      ],
      outTitle: 'ثم الطلب نفسه بلون لا تبلغه الأصباغ',
      out: 'غيّر الهدف إلى الكحلي #1B2A4A وأعد التشغيل. لن يخترع التطبيق وصفة: سيقول أقرب مطابقة واحتمال نجاحها، ويعرض أقرب بديل ممكن.',
    },
  }
  const sc = SCENARIO[lang]

  function startScenario() {
    setScenario(true)
    setOperation('exhaust')
    setFabricType('100% cotton single jersey')
    setGsm(180)
    setBatchKg(25)
    setHex('#B05A3C')
    setEndUse('apparel')
    setTolerance(1)
    setStep(0)
  }

  const canContinue = useMemo(() => (step === 2 ? /^#[0-9a-fA-F]{6}$/.test(hex) : true), [step, hex])

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-16">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t('Guided colour match', 'مطابقة اللون خطوة بخطوة')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(
            'Six short steps from a target colour to a recipe you can save. The other pages stay as they are; this puts them in order.',
            'ست خطوات قصيرة من اللون الهدف إلى وصفة قابلة للحفظ. بقية الصفحات كما هي، وهذه ترتّبها.',
          )}
        </p>
      </div>

      <ol className="flex flex-wrap gap-2">
        {steps.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => setStep(i)}
              className={
                'flex items-center gap-2 rounded-full px-3 py-1.5 text-[12px] ring-1 transition-colors ' +
                (i === step ? 'bg-primary text-primary-foreground ring-primary' : i < step ? 'bg-secondary text-secondary-foreground ring-border' : 'bg-card text-muted-foreground ring-border')
              }
            >
              <span className="font-mono">{i < step ? <Check className="size-3" /> : i + 1}</span>
              {label}
            </button>
          </li>
        ))}
      </ol>

      {scenario ? (
        <div className="rounded-2xl bg-secondary px-4 py-3 ring-1 ring-border">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold">{sc.title}</div>
            <button type="button" onClick={() => setScenario(false)} className="text-[12px] underline">
              {t('Exit the example', 'إنهاء المثال')}
            </button>
          </div>
          <p className="mt-1 text-[12.5px] text-muted-foreground">{sc.order}</p>
          <p className="mt-2 text-[12.5px]">
            <span className="font-medium">{t('This step', 'هذه الخطوة')}: </span>
            {sc.steps[Math.min(step, sc.steps.length - 1)]}
          </p>
          {step === 4 && achievable === false && (
            <div className="mt-2 rounded-xl bg-card px-3 py-2">
              <div className="text-[12.5px] font-medium">{sc.outTitle}</div>
              <p className="mt-1 text-[12px] text-muted-foreground">{sc.out}</p>
              <Button size="sm" variant="outline" className="mt-2" onClick={() => { setHex('#1B2A4A'); setStep(3) }}>
                {t('Try the navy variant', 'جرّب البديل الكحلي')}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-card px-4 py-3 ring-1 ring-border">
          <div>
            <div className="text-sm font-medium">{t('Not sure where to start?', 'لا تعرف من أين تبدأ؟')}</div>
            <p className="text-[12.5px] text-muted-foreground">
              {t('Walk a real order with me: 25 kg of cotton jersey in terracotta for apparel, six steps, about two minutes.', 'امشِ معي طلبًا حقيقيًا: 25 كجم قماش قطن بلون طيني لملابس، ست خطوات، نحو دقيقتين.')}
            </p>
          </div>
          <Button size="sm" onClick={startScenario}>{t('Start the worked example', 'ابدأ المثال المحلول')}</Button>
        </div>
      )}

      {error && <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}

      {step === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t('What are you doing?', 'ما نوع العملية؟')}</CardTitle>
            <CardDescription>
              {t('Only exhaust dyeing on cotton is wired to the model today. The others are shown so you know where they will live.', 'الصباغة بالاستنزاف على القطن هي المدعومة حاليًا. الأخريان مذكورتان لتعرف مكانهما لاحقًا.')}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            {[
              { id: 'exhaust', title: t('Exhaust dyeing', 'صباغة بالاستنزاف'), body: t('Cotton in a dye bath, salt and alkali added. This is what the model was built for.', 'القطن في حمّام الصبغة مع الملح والقلوي. هذا ما بُني له النموذج.'), ready: true },
              { id: 'continuous', title: t('Continuous padding', 'تغميس مستمر'), body: t('Pad, dry, fix. Not covered by the current model.', 'تغميس وتجفيف وتثبيت. غير مشمول في النموذج الحالي.'), ready: false },
              { id: 'garment', title: t('Garment dyeing', 'صباغة الملابس'), body: t('Finished pieces dyed in a drum. Not covered yet.', 'قطع جاهزة تُصبغ في أسطوانة. غير مشمولة بعد.'), ready: false },
            ].map((op) => (
              <button
                key={op.id}
                type="button"
                disabled={!op.ready}
                onClick={() => setOperation(op.id)}
                className={'rounded-xl p-4 text-start ring-1 transition-colors ' + (operation === op.id ? 'bg-secondary ring-primary' : 'bg-card ring-border') + (op.ready ? '' : ' cursor-not-allowed opacity-55')}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{op.title}</span>
                  {!op.ready && <Badge variant="outline">{t('later', 'لاحقًا')}</Badge>}
                </div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{op.body}</p>
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      {step === 1 && (
        <Card>
          <CardHeader>
            <CardTitle>{t('Fabric', 'القماش')}</CardTitle>
            <CardDescription>{t('Weight matters because it sets how much dye the fibre takes up, and the batch weight turns percentages into kilograms.', 'الوزن مهم لأنه يحدد ما يمتصه القماش من الصبغة، ووزن الدفعة يحوّل النسب إلى كيلوجرامات.')}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <label className="text-sm">
              {t('Fabric type', 'نوع القماش')}
              <Input className="mt-1" value={fabricType} onChange={(e) => setFabricType(e.target.value)} />
            </label>
            <label className="text-sm">
              {t('Weight per square metre (GSM)', 'الوزن لكل متر مربع (GSM)')}
              <InfoHint term="GSM">{t('Grams per square metre: how heavy the fabric is. A light jersey is about 140, a heavy one 240.', 'جرام لكل متر مربع: ثقل القماش. القميص الخفيف نحو 140 والثقيل 240.')}</InfoHint>
              <Input className="mt-1" type="number" value={gsm} onChange={(e) => setGsm(Number(e.target.value))} />
            </label>
            <label className="text-sm">
              {t('Batch weight (kg)', 'وزن الدفعة (كجم)')}
              <Input className="mt-1" type="number" value={batchKg} onChange={(e) => setBatchKg(Number(e.target.value))} />
            </label>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <CardHeader>
            <CardTitle>{t('Target colour', 'اللون الهدف')}</CardTitle>
            <CardDescription>{t('Type a code, use the colour picker, or upload a photo and click the colour in it.', 'اكتب الكود أو استخدم منتقي اللون أو ارفع صورة وانقر على اللون فيها.')}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-[180px_1fr]">
            <div>
              <div className="h-28 w-full rounded-xl ring-1 ring-border" style={{ background: hex }} />
              <Input className="mt-2 font-mono" value={hex} onChange={(e) => setHex(e.target.value.toUpperCase())} />
              <input
                type="color"
                aria-label={t('Colour picker', 'منتقي اللون')}
                value={/^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#B05A3C'}
                onChange={(e) => setHex(e.target.value.toUpperCase())}
                className="mt-2 h-9 w-full cursor-pointer rounded-lg bg-transparent"
              />
            </div>
            <div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-secondary px-3 py-2 text-sm ring-1 ring-border">
                <ImagePlus className="size-4" />
                {t('Upload a photo', 'ارفع صورة')}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files && e.target.files[0] && loadImage(e.target.files[0])} />
              </label>
              <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
                {t(
                  'A photo carries its own lighting and white balance, so a colour picked from it is approximate unless the shot was taken under a calibrated light.',
                  'الصورة تحمل إضاءتها وتوازنها الأبيض، لذا اللون المأخوذ منها تقريبي إلا إذا صُوّرت تحت إضاءة معايرة.',
                )}
              </p>
              {imageUrl && <p className="mt-1 text-[12px] text-muted-foreground">{t('Click anywhere on the photo to take that colour.', 'انقر في أي مكان في الصورة لأخذ ذلك اللون.')}</p>}
              <canvas ref={canvasRef} onClick={pickFromImage} className={'mt-2 w-full rounded-xl ring-1 ring-border ' + (imageUrl ? 'cursor-crosshair' : 'hidden')} />
            </div>
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <Card>
          <CardHeader>
            <CardTitle>{t('Dyeing conditions', 'ظروف الصباغة')}</CardTitle>
            <CardDescription>{t('These stay fixed while the recipe is chosen. The defaults are typical for exhaust cotton.', 'تبقى ثابتة أثناء اختيار الوصفة. القيم الافتراضية معتادة للقطن بالاستنزاف.')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="text-sm font-medium">{t('What is it for?', 'ما استخدامه النهائي؟')}</div>
              <p className="mb-2 text-[12px] text-muted-foreground">{t('This sets how close the colour has to be.', 'هذا يحدد مدى قرب اللون المطلوب.')}</p>
              <div className="flex flex-wrap gap-2">
                {END_USES.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setEndUse(u.id)
                      setTolerance(u.tol)
                    }}
                    className={'rounded-full px-3 py-1.5 text-[12.5px] ring-1 ' + (endUse === u.id ? 'bg-primary text-primary-foreground ring-primary' : 'bg-card ring-border')}
                  >
                    {lang === 'ar' ? u.ar : u.en} · {lang === 'ar' ? u.noteAr : u.noteEn}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="text-sm">
                {t('Salt (g/L)', 'الملح (جم/لتر)')}
                <InfoHint term="Salt">{t('Glauber salt pushes the dye onto the fibre. More salt means faster exhaustion, up to a point.', 'ملح جلاوبر يدفع الصبغة إلى القماش. الملح الأكثر يسرّع الاستنزاف إلى حدٍ ما.')}</InfoHint>
                <Input className="mt-1" type="number" value={process.salt} onChange={(e) => setProcess({ ...process, salt: Number(e.target.value) })} />
              </label>
              <label className="text-sm">
                {t('Alkali (g/L)', 'القلوي (جم/لتر)')}
                <InfoHint term="Alkali">{t('Soda ash makes the fibre react with the dye. Too little leaves dye unfixed, too much can hydrolyse it.', 'رماد الصودا يجعل القماش يتفاعل مع الصبغة. القليل يترك صبغة غير مثبتة والكثير يحللها.')}</InfoHint>
                <Input className="mt-1" type="number" value={process.alkali} onChange={(e) => setProcess({ ...process, alkali: Number(e.target.value) })} />
              </label>
              <label className="text-sm">
                {t('Temperature (°C)', 'الحرارة (°م)')}
                <Input className="mt-1" type="number" value={process.temperature} onChange={(e) => setProcess({ ...process, temperature: Number(e.target.value) })} />
              </label>
              <label className="text-sm">
                {t('Dyeing time (min)', 'زمن الصباغة (دقيقة)')}
                <Input className="mt-1" type="number" value={process.time} onChange={(e) => setProcess({ ...process, time: Number(e.target.value) })} />
              </label>
              <label className="text-sm">
                {t('Liquor ratio (1:x)', 'نسبة الحمّام (1:س)')}
                <InfoHint term="Liquor ratio">{t('Litres of water per kilogram of fabric. 1:10 means ten litres for every kilogram.', 'لترات الماء لكل كيلوجرام قماش. 1:10 يعني عشرة لترات لكل كيلوجرام.')}</InfoHint>
                <Input className="mt-1" type="number" value={process.liquorRatio} onChange={(e) => setProcess({ ...process, liquorRatio: Number(e.target.value) })} />
              </label>
              <label className="text-sm">
                {t('Acceptable colour difference', 'الفرق اللوني المقبول')}
                <InfoHint term="ΔE00">{t('The size of a colour difference as the eye sees it. Under 1 is a close match, 1 to 2 needs a lab check, above 2 reads as a different colour.', 'مقدار فرق اللون كما تراه العين. أقل من 1 قريب، ومن 1 إلى 2 يحتاج فحص معمل، وأكثر من 2 لون مختلف.')}</InfoHint>
                <Input className="mt-1" type="number" step="0.1" value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} />
              </label>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 4 && (
        <div className="space-y-4">
          {result && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-card px-4 py-3 ring-1 ring-border">
              <div className="size-10 rounded-lg ring-1 ring-border" style={{ background: hex }} />
              <div className="text-sm">
                <div className="font-medium">{t('Your target', 'هدفك')} <span dir="ltr">{hex}</span></div>
                <div className="text-muted-foreground">{plain.headline} · {plain.verdict}</div>
              </div>
              <Badge variant={plain.tone === 'success' ? 'default' : plain.tone === 'warning' ? 'secondary' : 'destructive'}>
                {plain.tone === 'success' ? t('close match', 'قريب') : plain.tone === 'warning' ? t('needs a lab check', 'يحتاج فحص معمل') : t('far off', 'بعيد')}
              </Badge>
            </div>
          )}
          {result && achievable === false && (
            <p className="rounded-xl bg-secondary px-4 py-3 text-sm">
              {t(
                'These three dyes do not reach that colour with 90% confidence at this tolerance. The closest match is ',
                'هذه الأصابع الثلاثة لا تبلغ ذلك اللون بثقة 90% عند هذه السماحية. أقرب مطابقة ',
              )}
              {plainDelta(result.recommendations && result.recommendations[0] ? result.recommendations[0].candidate.deltaE : null, lang).headline.replace(/^[^0-9]*/, '')}
              {t(
                ', and only about ',
                '، ونحو ',
              )}
              {Math.round(((result as unknown as { bestPPass?: number }).bestPPass ?? 0) * 100)}
              {t(
                ' in 100 lab dips would pass. Pick a nearer colour, loosen the tolerance, or accept a lab check.',
                ' من كل 100 عينة معمل تنجح. اختر لونًا أقرب أو خفّف السماحية أو اقبل فحص معمل.',
              )}
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-3">
            {result && result.recommendations.map((rec) => {
              const p = plainDelta(rec.candidate.deltaE, lang)
              return (
                <Card key={rec.kind}>
                  <CardHeader>
                    <CardTitle className="text-[15px]">{roles[rec.kind] || rec.label}</CardTitle>
                    <CardDescription>{lang === 'en' ? rec.summary : ''}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="size-9 rounded-md ring-1 ring-border" style={{ background: rec.candidate.hex }} />
                      <div className="text-[12px] text-muted-foreground">
                        {t('predicted', 'المتوقع')} <span dir="ltr">{rec.candidate.hex}</span>
                        <div className="font-mono text-[11px]">ΔE00 {rec.candidate.deltaE.toFixed(2)}</div>
                      </div>
                    </div>
                    <p className="text-sm font-medium">{p.headline}</p>
                    <p className="text-[12.5px] text-muted-foreground">{p.verdict}</p>
                    <p className="text-[12.5px] text-muted-foreground">
                      {plainChance(rec.candidate.pPass, lang)}
                      <InfoHint term="p(pass)">{t('The share of lab dips that passed with this recipe in the calibration set. A measured rate, not a promise.', 'نسبة عينات المعمل الناجحة بهذه الوصفة في مجموعة المعايرة. معدل مقيس وليس وعدًا.')}</InfoHint>
                    </p>
                    {kg && (
                      <div className="rounded-lg bg-muted/60 px-3 py-2 text-[12px]">
                        <div className="font-medium">{t('For a ', 'لدفعة ')}{batchKg} kg {t('batch', 'كجم')}</div>
                        <div className="mt-1 font-mono text-[11.5px]">
                          Y {kg.yellow.toFixed(2)} · R {kg.red.toFixed(2)} · B {kg.blue.toFixed(2)} kg
                        </div>
                        <div className="font-mono text-[11.5px]">
                          {t('salt', 'ملح')} {kg.salt.toFixed(2)} kg · {t('alkali', 'قلوي')} {kg.alkali.toFixed(2)} kg
                        </div>
                      </div>
                    )}
                    <p className="text-[12.5px]">{rec.candidate.cost.toFixed(2)} USD {t('per kg of fabric', 'لكل كجم قماش')}</p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t('Review and save', 'المراجعة والحفظ')}</CardTitle>
              <CardDescription>{t('This is what will be written to your history.', 'هذا ما سيُكتب في سجلك.')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid gap-2 sm:grid-cols-2">
                <div>{t('Operation: exhaust dyeing on cotton', 'العملية: صباغة بالاستنزاف على القطن')}</div>
                <div>{t('Fabric', 'القماش')}: {fabricType}, {gsm} g/m², {batchKg} kg</div>
                <div>{t('Target', 'الهدف')}: <span className="font-mono">{hex}</span></div>
                <div>{t('Conditions', 'الظروف')}: {process.salt} g/L, {process.alkali} g/L, {process.temperature} °C, {process.time} min, 1:{process.liquorRatio}</div>
                {chosen && (
                  <div className="sm:col-span-2">
                    {t('Recipe', 'الوصفة')}: {chosen.recipe.yellow}% / {chosen.recipe.red}% / {chosen.recipe.blue}% owf · {plain.headline}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button onClick={save} disabled={busy || savedId !== null || !chosen}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                  {savedId ? t('Saved', 'تم الحفظ') : t('Save to history', 'احفظ في السجل')}
                </Button>
                <Button variant="outline" onClick={() => chosen && downloadBatchSheet({
                  target_hex: hex,
                  predicted_hex: chosen.hex,
                  predicted_delta_e: chosen.deltaE,
                  fabric_type: fabricType,
                  fabric_gsm: gsm,
                  batch_kg: batchKg,
                  salt_gL: process.salt,
                  alkali_gL: process.alkali,
                  temperature_c: process.temperature,
                  time_min: process.time,
                  liquor_ratio: process.liquorRatio,
                  dyes: [
                    { commercial_name: 'Yellow 145', pct_owf: chosen.recipe.yellow, quantity_kg: (chosen.recipe.yellow * batchKg * 10) / 1000 },
                    { commercial_name: 'Red 195', pct_owf: chosen.recipe.red, quantity_kg: (chosen.recipe.red * batchKg * 10) / 1000 },
                    { commercial_name: 'Blue 222', pct_owf: chosen.recipe.blue, quantity_kg: (chosen.recipe.blue * batchKg * 10) / 1000 },
                  ],
                  title: t('Batch sheet', 'ورقة الدفعة'),
                })} disabled={!chosen}>
                  <Printer className="size-4" /> {t('Download batch sheet (PDF)', 'نزّل ورقة الدفعة (PDF)')}
                </Button>
                {savedId && (
                  <span className="text-[12.5px] text-muted-foreground">
                    {t('Saved. It is in', 'تم الحفظ. هو في')} <Link className="underline" href="/history">{t('History', 'السجل')}</Link>.
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('Lab dip result', 'نتيجة عينة المعمل')}</CardTitle>
              <CardDescription>{t('After dyeing, record what the lab actually measured. Predicted and actual then sit side by side.', 'بعد الصباغة سجّل ما قاسه المعمل فعلًا، ليظهر المتوقع والفعلي جنبًا إلى جنب.')}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-end gap-3">
              <label className="text-sm">
                {t('Measured colour', 'اللون المقيس')}
                <Input className="mt-1 w-40 font-mono" placeholder="#RRGGBB" value={actualHex} onChange={(e) => setActualHex(e.target.value.toUpperCase())} />
              </label>
              <Button variant="outline" onClick={recordDip} disabled={busy || !savedId || !/^#[0-9a-fA-F]{6}$/.test(actualHex)}>
                {t('Record dip', 'سجّل العينة')}
              </Button>
              {chosen && (
                <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
                  <span className="size-6 rounded ring-1 ring-border" style={{ background: chosen.hex }} />
                  {t('predicted', 'المتوقع')} {chosen.hex}
                </div>
              )}
              {actualNote && <span className="text-[12.5px] text-muted-foreground">{actualNote}</span>}
            </CardContent>
          </Card>
        </div>
      )}

      <div className="flex items-center justify-between">
        <Button variant="outline" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>
          <ArrowLeft className="size-4" /> {t('Back', 'رجوع')}
        </Button>
        {step < 4 ? (
          <Button onClick={() => (step === 3 ? runRecommendations() : setStep(step + 1))} disabled={!canContinue || busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null}
            {step === 3 ? t('Get recommendations', 'اطلب التوصيات') : t('Next', 'التالي')} <ArrowRight className="size-4 rtl:rotate-180" />
          </Button>
        ) : step === 4 ? (
          <Button onClick={() => setStep(5)} disabled={!result}>
            {t('Review', 'مراجعة')} <ArrowRight className="size-4 rtl:rotate-180" />
          </Button>
        ) : (
          <Link href="/recommend" className="text-sm underline">
            {t('Open the full recommendation page', 'افتح صفحة التوصية الكاملة')}
          </Link>
        )}
      </div>
    </div>
  )
}
