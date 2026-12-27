export function Brand({ className = '' }: { className?: string }) {
  return (
    <span lang="en" dir="ltr" className={'block font-semibold italic tracking-[0.03em] leading-[1.2] text-[#24211F] dark:text-[#F2EFEA] ' + className} style={{ fontFamily: 'var(--font-brand), Georgia, serif' }}>
      Nasaq
    </span>
  )
}
