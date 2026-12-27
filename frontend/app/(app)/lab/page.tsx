'use client'

import { useCallback, useEffect, useState } from 'react'
import { PageHeader } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useLang } from '@/components/lang-provider'
import { getJson, saveState, loadState } from '@/lib/api'

type Found = { dyes: { name: string; pct: number }[]; predicted_hex: string; raw_lab: number[]; delta_e: number; cost: number; estimate: boolean }
type Trial = { id: number; status: string; shade: string; delta_e: number }

async function send<T>(url: string, body: unknown = {}): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json()
  if (!res.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Request failed')
  return data
}

export default function LabPage() {
  const { t } = useLang()
  const [hex, setHex] = useState('#1F6F5C')
  const [shade, setShade] = useState('')
  const [found, setFound] = useState<Found[]>([])
  const [picked, setPicked] = useState<Found | null>(null)
  const [lab, setLab] = useState({ L: '', a: '', b: '' })
  const [trials, setTrials] = useState<Trial[]>([])
  const [active, setActive] = useState<{ id: number; n: number } | null>(null)
  const [base, setBase] = useState({ dips: '', cost: '', minutes: '', kwh: '' })
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    const data = await getJson<{ trials: Trial[]; version: { id: number; n: number } | null }>('/api/lab/trials')
    setTrials(data.trials)
    setActive(data.version)
  }, [])

  useEffect(() => {
    refresh().catch((e) => setNote(e.message))
    loadState<typeof base>('baseline').then((v) => v && setBase(v)).catch(() => null)
  }, [refresh])

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true)
    setNote('')
    try {
      await work()
      await refresh()
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }

  const match = () =>
    run(async () => {
      const data = await send<{ measured: Found[]; estimated: Found[] }>('/api/lab/match', { target_hex: hex })
      setFound([...data.measured, ...data.estimated])
      setPicked(null)
    })

  const record = () =>
    run(async () => {
      if (!picked || !shade || Object.values(lab).some((v) => v === '')) throw new Error(t('Pick a recipe, name the shade and enter L*, a*, b*.', 'اختر وصفة وسمّ الدرجة واكتب L* و a* و b*.'))
      await send('/api/lab/trials', { shade, target_hex: hex, recipe: picked.dyes, raw_lab: picked.raw_lab, estimate: picked.estimate, L: +lab.L, a: +lab.a, b: +lab.b })
      setLab({ L: '', a: '', b: '' })
    })

  const learn = () =>
    run(async () => {
      const r = await send<{ accepted: boolean; before: number; after: number }>('/api/lab/learn')
      setNote(`ΔE ${r.before} → ${r.after}. ${r.accepted ? t('New factory correction applied.', 'تم تطبيق تصحيح المصنع الجديد.') : t('No improvement, so nothing changed.', 'لا يوجد تحسن، فلم يتغير شيء.')}`)
    })

  const reviewed = trials.filter((x) => x.status === 'verified')
  const done = new Set(reviewed.filter((x) => x.delta_e <= 1).map((x) => x.shade))
  const dips = done.size ? reviewed.filter((x) => done.has(x.shade)).length / done.size : 0
  const saved = done.size && base.dips ? (+base.dips - dips) * done.size : null
  const fields = [
    ['dips', t('Lab dips per shade before', 'عدد العينات للدرجة قبل النظام')],
    ['cost', t('Material cost per dip', 'تكلفة خامات العينة')],
    ['minutes', t('Minutes per dip', 'دقائق العينة')],
    ['kwh', t('kWh per dip', 'طاقة العينة kWh')],
  ] as const

  return (
    <>
      <PageHeader title={t('Factory lab', 'معمل المصنع')} description={t('Match with every dye in your library, validate lab dips and let verified results correct the predictions.', 'طابق بكل أصباغ مكتبتك، وسجّل العينات، ودع النتائج المعتمدة تصحح التوقعات.')} />
      {note && <p role="status" className="mb-4 rounded-xl bg-secondary px-4 py-3 text-sm">{note}</p>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{t('1. Match a color', '١. طابق لونًا')}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex gap-3">
              <input type="color" value={hex} onChange={(e) => { setHex(e.target.value); setFound([]); setPicked(null) }} aria-label={t('Target color', 'اللون المطلوب')} className="h-10 w-20" />
              <Button onClick={match} disabled={busy}>{busy ? t('Working…', 'جارٍ الحساب…') : t('Find recipes', 'ابحث عن وصفات')}</Button>
            </div>
            {found.map((r, i) => (
              <button key={i} type="button" onClick={() => setPicked(r)} className={'flex gap-3 rounded-xl p-3 text-start ring-1 ' + (picked === r ? 'ring-2 ring-primary' : 'ring-border')}>
                <span className="size-12 shrink-0 rounded-lg" style={{ background: r.predicted_hex }} />
                <span className="text-[13px]">
                  <span className="block font-medium">{r.dyes.map((d) => `${d.name} ${d.pct}%`).join(' + ')}</span>
                  <span className="block text-muted-foreground">{r.estimate ? '' : `ΔE ${r.delta_e} · `}${r.cost}/kg · {r.estimate ? t('Estimate only, measure the dye first', 'تقديري فقط، قِس الصبغة أولًا') : t('Measured dyes', 'أصباغ مقاسة')}</span>
                </span>
              </button>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t('2. Lab dip validation', '٢. تحقق العينة المعملية')}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Input placeholder={t('Shade name', 'اسم الدرجة')} value={shade} onChange={(e) => setShade(e.target.value)} />
            <div className="grid grid-cols-3 gap-2">
              {(['L', 'a', 'b'] as const).map((k) => (
                <Input key={k} type="number" placeholder={`${k}* (D65/10°)`} value={lab[k]} onChange={(e) => setLab({ ...lab, [k]: e.target.value })} />
              ))}
            </div>
            <Button onClick={record} disabled={busy}>{t('Record result', 'سجّل النتيجة')}</Button>
            <ul className="flex max-h-64 flex-col gap-2 overflow-auto text-[13px]">
              {trials.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-2">
                  <span>{x.shade} · ΔE {x.delta_e} · {x.status}</span>
                  {x.status === 'pending' && (
                    <span className="flex gap-1">
                      <Button size="sm" variant="outline" onClick={() => run(() => send(`/api/lab/trials/${x.id}/review`, { status: 'verified' }))}>{t('Verify', 'اعتمد')}</Button>
                      <Button size="sm" variant="outline" onClick={() => run(() => send(`/api/lab/trials/${x.id}/review`, { status: 'rejected' }))}>{t('Reject', 'ارفض')}</Button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Nasaq Continuous Learning</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <p>{active ? t(`Factory correction #${active.id} is active, built from ${active.n} trials.`, `تصحيح المصنع رقم ${active.id} مفعّل من ${active.n} تجربة.`) : t('No factory correction yet. Verify at least 5 trials.', 'لا يوجد تصحيح بعد. اعتمد ٥ تجارب على الأقل.')}</p>
            <div className="flex gap-2">
              <Button onClick={learn} disabled={busy}>{t('Learn from verified trials', 'تعلّم من التجارب المعتمدة')}</Button>
              {active && <Button variant="outline" onClick={() => run(() => send('/api/lab/rollback'))}>{t('Turn off', 'إيقاف')}</Button>}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t('Savings report', 'تقرير التوفير')}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              {fields.map(([k, label]) => (
                <label key={k} className="text-xs">{label}<Input type="number" value={base[k]} onChange={(e) => setBase({ ...base, [k]: e.target.value })} onBlur={() => saveState('baseline', base).catch(() => null)} /></label>
              ))}
            </div>
            {saved === null ? (
              <p className="text-muted-foreground">{t('Enter your baseline and verify a shade within ΔE 1.', 'أدخل أرقامك السابقة واعتمد درجة بفرق ΔE لا يتعدى 1.')}</p>
            ) : (
              <p>{t('Per shade now', 'العينات للدرجة حاليًا')}: {dips.toFixed(1)} · {t('Dips saved', 'العينات الموفرة')}: {saved.toFixed(1)} · {t('Materials', 'الخامات')}: {(saved * +base.cost).toFixed(2)} · {t('Hours', 'الساعات')}: {((saved * +base.minutes) / 60).toFixed(1)} · kWh: {(saved * +base.kwh).toFixed(1)}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
