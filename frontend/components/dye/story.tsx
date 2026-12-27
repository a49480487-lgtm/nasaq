'use client'

import { useLang } from '@/components/lang-provider'
import { Button } from '@/components/ui/button'

const PARTS = [
  { en: ['Three recipes for your shade', 'Pick a target color and compare the most accurate, the balanced and the cheapest recipe side by side.'], ar: ['تلات تركيبات للونك', 'حدد اللون المطلوب وقارن بين الأدق والمتوازنة والأرخص جنب بعض.'] },
  { en: ['See the gap before you dye', 'Each recipe shows its predicted color, the difference from your target and the cost per kilogram.'], ar: ['اعرف الفرق قبل ما تصبغ', 'كل تركيبة بتعرض لونها المتوقع، وفرقه عن هدفك، وتكلفة الكيلو.'] },
  { en: ['Your dyes, your prices', 'Save your dye list and prices, and come back to every recommendation in your history.'], ar: ['أصباغك وأسعارك', 'احفظ قايمة الصبغات وأسعارها، وارجع لأي توصية من السجل.'] },
  { en: ['More than color', 'Estimate cotton jersey weight from knit settings, and classify Raman spectra of dyed fabric.'], ar: ['أكتر من اللون', 'توقع وزن قماش الجيرسيه من إعدادات التريكو، وصنّف أطياف رامان للقماش المصبوغ.'] },
]

export function Story() {
  const { t, lang } = useLang()
  return (
    <>
      {PARTS.map((part, i) => {
        const [title, body] = part[lang]
        return (
          <section key={title} className={'flex min-h-[80svh] items-center lg:px-[8vw] ' + (i % 2 ? 'justify-start' : 'justify-end')}>
            <div className="relative z-10 max-w-md rounded-3xl bg-popover/85 p-7 backdrop-blur-xl">
              <h2 className="text-3xl font-bold tracking-tight text-balance">{title}</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{body}</p>
            </div>
          </section>
        )
      })}
      <section className="flex min-h-svh items-center justify-center text-center">
        <div className="relative z-10 flex flex-col items-center gap-4 rounded-3xl bg-popover/90 p-8 backdrop-blur-xl">
        <h2 className="relative z-10 text-4xl font-bold tracking-tight text-balance">{t('Start with your first shade', 'ابدأ بأول درجة ليك')}</h2>
        <Button className="relative z-10" onClick={() => document.getElementById('account')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
          {t('Sign in or create an account', 'سجل دخول أو اعمل حساب')}
        </Button>
        </div>
      </section>
    </>
  )
}
