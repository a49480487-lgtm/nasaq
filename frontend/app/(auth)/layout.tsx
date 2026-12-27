import { AuthShowcase } from '@/components/dye/auth-showcase'
import { Story } from '@/components/dye/story'
import { Brand } from '@/components/brand'
import { ThemeToggle } from '@/components/theme-provider'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex flex-col overflow-x-clip px-4">
      <div className="absolute top-5 right-5 z-20">
        <ThemeToggle />
      </div>
      <section className="flex min-h-svh flex-col items-center justify-center gap-6 py-16 lg:items-end lg:pr-[6vw]">
      <div id="account" className="relative z-10 w-full max-w-sm rounded-3xl border border-white/50 bg-white/30 p-3 pt-6 shadow-xl backdrop-blur-2xl transition-all duration-500 max-lg:order-1 dark:border-white/10 dark:bg-white/5 [&_[data-slot=card]]:bg-transparent [&_[data-slot=card]]:shadow-none [&_[data-slot=card]]:ring-0">
        <div className="mb-6 flex flex-col items-center gap-1 text-center">
          <span className="mb-2 flex size-11 items-center justify-center rounded-full bg-[#fbf8f5]/90 shadow-[0_1px_2px_rgba(70,50,40,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] ring-1 ring-white/70">
            <svg viewBox="0 0 32 32" className="size-6" aria-hidden="true">
              <circle cx="12.5" cy="13" r="6" fill="#E8964B" fillOpacity="0.9" style={{ mixBlendMode: 'multiply' }} />
              <circle cx="19.5" cy="13" r="6" fill="#E2A7A2" fillOpacity="0.9" style={{ mixBlendMode: 'multiply' }} />
              <circle cx="16" cy="19" r="6" fill="#7E9F7F" fillOpacity="0.9" style={{ mixBlendMode: 'multiply' }} />
            </svg>
          </span>
          <Brand className="text-[46px]" />
        </div>
        {children}
      </div>
      <AuthShowcase />
      </section>
      <Story />
    </main>
  )
}
