import { cn } from '@/lib/utils'
import { gradeDeltaE } from '@/lib/color'
import type { HistoryStatus } from '@/lib/sample-data'

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: React.ReactNode
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <h1 className="text-[27px] leading-tight font-semibold tracking-[-0.025em] text-balance md:text-[31px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-muted-foreground text-pretty">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Swatch({ hex, className, label }: { hex: string; className?: string; label?: string }) {
  return (
    <span
      role="img"
      aria-label={label ?? `Color ${hex}`}
      className={cn('inline-block size-6 shrink-0 rounded-[8px] shadow-[inset_0_0_0_1px_rgb(90_70_60/0.14)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.18)]', className)}
      style={{ backgroundColor: hex }}
    />
  )
}

const TONE_CLASSES = {
  success: 'bg-[#7E9F7F]/18 text-[#41694A] ring-[#7E9F7F]/35 dark:text-[#9DC4A4]',
  warning: 'bg-[#E8964B]/18 text-[#8A5218] ring-[#E8964B]/35 dark:text-[#F0BE8B]',
  destructive: 'bg-[#B4433B]/12 text-[#A13C35] ring-[#B4433B]/25 dark:text-[#E08A82]',
  neutral: 'bg-white/55 text-muted-foreground ring-[rgba(90,70,60,0.14)] dark:bg-white/8 dark:ring-white/12',
  teal: 'bg-[#E8964B]/16 text-[#A2561A] ring-[#E8964B]/35 dark:text-[#F0BE8B]',
} as const

export type Tone = keyof typeof TONE_CLASSES

export function Pill({ tone = 'neutral', children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ring-1 ring-inset backdrop-blur-[2px]',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export function DeltaEPill({ value, className }: { value: number; className?: string }) {
  const grade = gradeDeltaE(value)
  return (
    <Pill tone={grade.tone} className={cn('font-mono', className)}>
      {value.toFixed(2)}
    </Pill>
  )
}

const STATUS_TONE: Record<HistoryStatus, Tone> = {
  Approved: 'success',
  'Lab trial': 'teal',
  Pending: 'warning',
  Rejected: 'destructive',
}

export function StatusPill({ status }: { status: HistoryStatus }) {
  return <Pill tone={STATUS_TONE[status]}>{status}</Pill>
}

export const usd = (v: number, digits = 3) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v)

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

/** Marks pages whose numbers are seeded demo data, not produced by the model/backend. */
export function DemoNotice({ children }: { children?: React.ReactNode }) {
  return (
    <div className="mb-5 rounded-[18px] bg-white/45 px-4 py-2.5 text-[11.5px] leading-relaxed text-muted-foreground ring-1 ring-[rgba(90,70,60,0.13)] backdrop-blur-[18px] dark:bg-white/6 dark:ring-white/10">
      <span className="font-medium text-foreground">Demo data.</span>{' '}
      {children ?? 'This page shows seeded sample records, not real production data or model output.'}
    </div>
  )
}
