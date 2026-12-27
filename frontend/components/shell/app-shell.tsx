'use client'

import { ShellRibbon } from '@/components/dye/shell-ribbon'
import { Brand } from '@/components/brand'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ChevronDown, LogOut, Menu, X } from 'lucide-react'
import { AppSidebar } from './app-sidebar'
import { NAV_GROUPS, NAV_ITEMS } from './nav-items'

const TRANSLATED = ['/', '/start', '/cotton', '/recommend', '/dyes', '/history', '/fabric', '/raman', '/model']
import { cn } from '@/lib/utils'
import { ThemeToggle } from '@/components/theme-provider'
import { useLang } from '@/components/lang-provider'
import { ModelStatus } from './model-status'

export function AppShell({ children }: { children: React.ReactNode }) {
  const { lang } = useLang()
  const [mobileOpen, setMobileOpen] = useState(false)
  const pathname = usePathname()
  const router = useRouter()
  const mainDir = lang === 'ar' && !TRANSLATED.includes(pathname) ? 'ltr' : undefined
  const [user, setUser] = useState<{ name: string; email: string } | null>(null)
  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then(setUser)
      .catch(() => null)
  }, [])
  const initials = (user?.name ?? '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  const signOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.replace('/login')
    router.refresh()
  }

  return (
    <div className="flex min-h-svh flex-col">
      <ShellRibbon />
      <div
        className={cn('fixed inset-0 z-40 bg-[#2a2421]/35 backdrop-blur-[2px] transition-opacity lg:hidden', mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0')}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-72 p-3 transition-transform duration-300 ease-out lg:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="Mobile navigation"
      >
        <AppSidebar onNavigate={() => setMobileOpen(false)} />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="absolute top-6 right-6 rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-white/70 hover:text-foreground"
        >
          <X className="size-4" />
          <span className="sr-only">Close navigation</span>
        </button>
      </aside>

      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/95 pt-3 pb-2 backdrop-blur-md md:pt-4">
        <div className="mx-auto w-full max-w-[1400px] px-3 md:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-full bg-white/55 p-2 text-muted-foreground ring-1 ring-white/60 backdrop-blur-[18px] transition-colors hover:bg-white/80 hover:text-foreground lg:hidden"
            >
              <Menu className="size-4" />
              <span className="sr-only">Open navigation</span>
            </button>

            <Link href="/" className="flex shrink-0 items-center gap-2.5">
              <LogoMark />
              <span className="hidden leading-tight sm:block">
                <Brand className="text-[30px]" />
              </span>
            </Link>

            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              <LangToggle />
              <ThemeToggle />
              <ModelStatus />
              <div className="flex items-center gap-2 rounded-full bg-white/55 py-1 pr-1 pl-1 ring-1 ring-white/60 backdrop-blur-[18px] dark:bg-white/8 dark:ring-white/10">
                <div
                  className="flex size-7 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground"
                  aria-hidden="true"
                >
                  {initials}
                </div>
                <div className="hidden pr-1 text-[11px] leading-tight xl:block">
                  <p className="font-medium">{user?.name ?? '…'}</p>
                  <p className="max-w-36 truncate text-muted-foreground">{user?.email ?? ''}</p>
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-white/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <LogOut className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">Sign out</span>
                </button>
              </div>
            </div>
          </div>

          <nav aria-label="Main" className="mt-2.5 hidden lg:block">
            <ul className="flex flex-wrap items-center gap-0.5 rounded-full bg-white/55 p-1.5 shadow-[0_1px_2px_rgba(70,50,40,0.06),0_4px_14px_-10px_rgba(70,50,40,0.2),inset_0_1px_0_rgba(255,255,255,0.8)] ring-1 ring-white/60 backdrop-blur-[18px] dark:bg-white/8 dark:ring-white/10">
              {NAV_ITEMS.filter((item) => item.group === 'main').map((item) => {
                const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
                return (
                  <li key={item.href} className="min-w-0">
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors duration-200',
                        active
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:bg-white/70 hover:text-foreground dark:hover:bg-white/10',
                      )}
                    >
                      <item.icon className="size-3.5" aria-hidden="true" />
                      {lang === 'ar' && 'labelAr' in item ? item.labelAr : item.label}
                    </Link>
                  </li>
                )
              })}
              {NAV_GROUPS.filter((group) => group.id !== 'main').map((group) => {
                const items = NAV_ITEMS.filter((item) => item.group === group.id)
                const current = items.some((item) => pathname.startsWith(item.href))
                return (
                  <li key={group.id} className="group relative">
                    <button type="button" aria-haspopup="true" className={cn('flex items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] font-medium', current ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
                      {lang === 'ar' ? group.labelAr : group.label}
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    </button>
                    <div className="invisible absolute start-0 top-full z-50 pt-2 group-focus-within:visible group-hover:visible">
                      <ul className="min-w-52 rounded-2xl bg-popover p-1.5 shadow-lg ring-1 ring-border">
                        {items.map((item) => (
                          <li key={item.href}>
                            <Link href={item.href} onClick={(e) => e.currentTarget.blur()} aria-current={pathname.startsWith(item.href) ? 'page' : undefined} className="flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] whitespace-nowrap hover:bg-accent aria-[current=page]:font-semibold">
                              <item.icon className="size-3.5" aria-hidden="true" />
                              {lang === 'ar' ? item.labelAr : item.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </li>
                )
              })}
            </ul>
          </nav>
        </div>
      </header>

      <main dir={mainDir} className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-5 pb-10 md:px-6 md:pt-6">{children}</main>
    </div>
  )
}

function LogoMark() {
  return (
    <span className="flex size-9 items-center justify-center rounded-full bg-[#fbf8f5]/90 shadow-[0_1px_2px_rgba(70,50,40,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] ring-1 ring-white/70">
      <svg viewBox="0 0 32 32" className="size-5" aria-hidden="true">
        <circle cx="12.5" cy="13" r="6" fill="#E8964B" fillOpacity="0.9" style={{ mixBlendMode: 'multiply' }} />
        <circle cx="19.5" cy="13" r="6" fill="#E2A7A2" fillOpacity="0.9" style={{ mixBlendMode: 'multiply' }} />
        <circle cx="16" cy="19" r="6" fill="#7E9F7F" fillOpacity="0.9" style={{ mixBlendMode: 'multiply' }} />
      </svg>
    </span>
  )
}

function LangToggle() {
  const { lang, setLang } = useLang()
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}
      className="inline-flex h-8 items-center gap-1 rounded-full bg-secondary px-3 text-[12px] font-medium text-secondary-foreground ring-1 ring-border hover:bg-secondary/80"
      aria-label="Switch language"
    >
      {lang === 'en' ? 'العربية' : 'English'}
    </button>
  )
}

function EnglishOnlyNotice() {
  const { lang } = useLang()
  const pathname = usePathname()
  const translated = TRANSLATED
  if (lang !== 'ar' || translated.includes(pathname)) return null
  return (
    <div className="mx-auto mt-2 w-full max-w-[1400px] px-3">
      <p className="rounded-xl bg-secondary px-3 py-2 text-[12px] text-muted-foreground">
        هذه الصفحة بالإنجليزية فقط في هذه النسخة، ولذلك تبقى من اليسار إلى اليمين. الصفحة المترجمة: مطابقة اللون خطوة بخطوة.
      </p>
    </div>
  )
}
