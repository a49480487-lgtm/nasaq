'use client'

import { useLang } from '@/components/lang-provider'
import { FabricSwatch } from './fabric-swatch'

export function FabricCompare({ target, predicted }: { target: string; predicted: string }) {
  const { t } = useLang()
  const sides = [
    { hex: target, label: t('Your target', 'لونك المطلوب') },
    { hex: predicted, label: t('Predicted for the selected recipe', 'المتوقع للوصفة المختارة') },
  ]
  return (
    <div className="grid gap-4 rounded-2xl bg-[#e8e8e8] p-4 sm:grid-cols-2 dark:bg-[#1c1c1e]">
      {sides.map((side) => (
        <div key={side.label}>
          <p className="mb-2 text-sm font-medium">
            {side.label} <span dir="ltr" className="font-mono text-[12px] text-muted-foreground">{side.hex}</span>
          </p>
          <FabricSwatch hex={side.hex} className="h-56" />
        </div>
      ))}
    </div>
  )
}
