'use client'

import { Brand } from '@/components/brand'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LifeBuoy } from 'lucide-react'
import { NAV_GROUPS, NAV_ITEMS } from './nav-items'
import { useLang } from '@/components/lang-provider'
import { useStore } from '@/components/store-provider'
import { cn } from '@/lib/utils'

export function AppSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { lang } = useLang()
  const pathname = usePathname()
  const { history, dyes } = useStore()
  const pending = history.filter((h) => h.status === 'Pending' || h.status === 'Lab trial').length
  const lowStock = dyes.filter((d) => d.stockKg < d.reorderKg).length

  return (
    <div className="flex h-full flex-col rounded-[28px] bg-[#f4efe8]/95 text-foreground shadow-[0_8px_30px_-12px_rgba(70,50,40,0.35)] ring-1 ring-white/70 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <span className="flex size-9 items-center justify-center rounded-full bg-white/80 ring-1 ring-white/80">
          <svg viewBox="0 0 32 32" className="size-5" aria-hidden="true">
            <circle cx="12.5" cy="13" r="6" fill="#E8964B" fillOpacity="0.9" style={{ mixBlendMode: 'multiply' }} />
            <circle cx="19.5" cy="13" r="6" fill="#E2A7A2" fillOpacity="0.9" style={{ mixBlendMode: 'multiply' }} />
            <circle cx="16" cy="19" r="6" fill="#7E9F7F" fillOpacity="0.9" style={{ mixBlendMode: 'multiply' }} />
          </svg>
        </span>
        <div className="leading-tight">
          <Brand className="text-[30px]" />
        </div>
      </div>

      <nav className="flex-1 px-3 py-2" aria-label="Main">
        {NAV_GROUPS.map((group) => (
        <div key={group.id} className="pb-3">
        <p className="px-3 pb-1 text-[11px] font-medium text-muted-foreground">{lang === 'ar' ? group.labelAr : group.label}</p>
        <ul className="flex flex-col gap-0.5">
          {NAV_ITEMS.filter((item) => item.group === group.id).map((item) => {
            const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
            const badge = item.href === '/history' ? pending : item.href === '/dyes' ? lowStock : 0
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-3 rounded-full px-3 py-2 text-[13px] transition-colors duration-200',
                    active
                      ? 'bg-primary font-medium text-primary-foreground'
                      : 'text-muted-foreground hover:bg-white/70 hover:text-foreground',
                  )}
                >
                  <item.icon className={cn('size-4', active && 'text-primary-foreground')} />
                  <span className="flex-1">{lang === 'ar' && 'labelAr' in item ? item.labelAr : item.label}</span>
                  {badge > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 font-mono text-[10px]',
                        active ? 'bg-white/20 text-primary-foreground' : 'bg-white/80 text-foreground',
                      )}
                    >
                      {badge}
                    </span>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
        </div>
        ))}
      </nav>

      <div className="m-3 rounded-[18px] bg-white/55 p-4 ring-1 ring-white/70">
        <p className="text-[11px] font-semibold">Data source</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">Synthetic · simulated spectra, D65 / 10°</p>
        <div className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="size-1.5 rounded-full bg-[#7E9F7F]" aria-hidden="true" />
          No instrument connected
        </div>
      </div>
      <div className="px-5 pb-4">
        <a
          href="mailto:support@tci.example"
          className="flex items-center gap-2 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
        >
          <LifeBuoy className="size-3.5" />
          Support & documentation
        </a>
      </div>
    </div>
  )
}
