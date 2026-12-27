'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { HistoryDetailDialog } from '@/components/history/history-detail-dialog'
import { useLang } from '@/components/lang-provider'
import { useStore } from '@/components/store-provider'
import { usd } from '@/components/shared'

const KNIT = [
  'linear-gradient(105deg, rgb(255 255 255 / .16), transparent 35%, rgb(0 0 0 / .22) 62%, rgb(255 255 255 / .08) 85%, rgb(0 0 0 / .12))',
  'repeating-linear-gradient(90deg, rgb(255 255 255 / .09) 0 1.5px, transparent 1.5px 3px, rgb(0 0 0 / .13) 3px 4.5px, transparent 4.5px 6px)',
  'repeating-linear-gradient(0deg, rgb(0 0 0 / .08) 0 2px, transparent 2px 5px)',
].join(',')

export function ShadeShelf() {
  const { t } = useLang()
  const { history } = useStore()
  const [activeId, setActiveId] = useState<string | null>(null)
  const latest = [...history].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)

  return (
    <section className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{t('Your latest shades', 'آخر درجاتك')}</h2>
          <p className="text-[13px] text-muted-foreground">
            {latest.length ? t('Predicted colors from your saved recipes. Open one for details.', 'الألوان المتوقعة من وصفاتك المحفوظة. افتح أي واحدة للتفاصيل.') : t('Saved recipes will show here as fabric swatches.', 'الوصفات المحفوظة هتظهر هنا كعينات قماش.')}
          </p>
        </div>
        <Button size="lg" className="h-12 px-7 text-base" nativeButton={false} render={<Link href="/start" />}>
          <Sparkles data-icon="inline-start" />
          {t('Start a color match', 'ابدأ مطابقة لون')}
        </Button>
      </div>
      {latest.length > 0 && (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {latest.map((h) => (
            <li key={h.id}>
              <button type="button" onClick={() => setActiveId(h.id)} className="w-full rounded-2xl bg-card p-2 text-start ring-1 ring-border transition-transform hover:-translate-y-0.5">
                <span className="block h-28 rounded-xl" style={{ backgroundColor: h.predictedHex, backgroundImage: KNIT }} />
                <span className="mt-2 block truncate px-1 text-[13px] font-medium">{h.shadeName}</span>
                <span className="flex justify-between gap-2 px-1 pb-1 text-[11.5px] text-muted-foreground" dir="ltr">
                  <span>ΔE {h.deltaE.toFixed(2)}</span>
                  <span>{usd(h.cost)}/kg</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <HistoryDetailDialog entry={history.find((h) => h.id === activeId) ?? null} onOpenChange={(open) => !open && setActiveId(null)} />
    </section>
  )
}
