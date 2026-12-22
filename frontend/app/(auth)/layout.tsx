import { ThemeToggle } from '@/components/theme-provider'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-svh items-center justify-center px-4 py-10">
      <div className="absolute top-5 right-5">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-1 text-center">
          <span className="mb-2 flex size-11 items-center justify-center rounded-full bg-[#fbf8f5]/90 shadow-[0_1px_2px_rgba(70,50,40,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] ring-1 ring-white/70">
            <svg viewBox="0 0 32 32" className="size-6" aria-hidden="true">
              <circle cx="12.5" cy="13" r="6" fill="#E8964B" fillOpacity="0.9" style={{ mixBlendMode: 'multiply' }} />
              <circle cx="19.5" cy="13" r="6" fill="#E2A7A2" fillOpacity="0.9" style={{ mixBlendMode: 'multiply' }} />
              <circle cx="16" cy="19" r="6" fill="#7E9F7F" fillOpacity="0.9" style={{ mixBlendMode: 'multiply' }} />
            </svg>
          </span>
          <p className="text-[15px] font-semibold tracking-[-0.01em]">Textile Color</p>
          <p className="text-[10px] font-medium tracking-[0.16em] text-muted-foreground uppercase">Intelligence</p>
        </div>
        {children}
      </div>
    </main>
  )
}
