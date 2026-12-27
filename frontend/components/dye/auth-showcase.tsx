'use client'

import { useEffect, useState } from 'react'
import { useLang } from '@/components/lang-provider'
import { FabricDye } from './fabric-dye'

const SHADES = ['#B05A3C', '#1B2A4A', '#6F8A6A', '#C9952F', '#8E3B4F', '#3F7C85']

export function AuthShowcase() {
  const { t } = useLang()
  const [hex, setHex] = useState('')
  useEffect(() => {
    if (hex) localStorage.setItem('nasaq-shade', hex)
  }, [hex])
  return (
    <>
    <div className="relative z-10 order-first w-full max-w-xl lg:absolute lg:top-10 lg:left-10">
      <h1 className="text-4xl leading-tight font-bold tracking-tight text-balance lg:text-6xl">
        {t('The color you picture,', 'اللون اللي في بالك،')}
        <span className="block transition-colors duration-700" style={{ color: `color-mix(in srgb, ${hex || 'var(--foreground)'} 60%, var(--foreground))` }}>
          {t('on real cotton.', 'على قطن حقيقي.')}
        </span>
      </h1>
      <p className="mt-3 max-w-md text-[15px] text-muted-foreground">
        {t('Choose a shade, get a dye recipe, and see its cost before you fill the bath.', 'اختار الدرجة، وخد تركيبة الصبغة، واعرف تكلفتها قبل ما تملا الحمّام.')}
      </p>
    </div>
    <FabricDye hex={hex}>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-popover/85 px-4 py-3 backdrop-blur-xl">
        <p className="w-full text-sm font-medium">{t('Pick a shade and watch it take to cotton', 'اختر لونًا وشاهده يصبغ القطن')}</p>
        {SHADES.map((s) => (
          <button key={s} type="button" aria-label={s} aria-pressed={hex === s} onClick={() => setHex(s)} className={'size-8 rounded-full ring-offset-2 ' + (hex === s ? 'ring-2 ring-primary' : 'ring-1 ring-border')} style={{ background: s }} />
        ))}
        <input type="color" aria-label={t('Your own color', 'لونك الخاص')} value={hex || '#ffffff'} onChange={(e) => setHex(e.target.value.toUpperCase())} className="h-8 w-12 cursor-pointer bg-transparent" />
      </div>
    </FabricDye>
    </>
  )
}
