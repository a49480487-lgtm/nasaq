'use client'

import { useEffect, useState } from 'react'

const SEEN_KEY = 'nasaq.hints.dismissed'

/** A small, dismissible explanation of a term, sitting next to the term itself. */
export function InfoHint({ term, children }: { term: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SEEN_KEY)
      const seen: string[] = raw ? JSON.parse(raw) : []
      setDismissed(seen.includes(term))
    } catch {
      /* private mode: keep the hint */
    }
  }, [term])

  function hide() {
    setDismissed(true)
    setOpen(false)
    try {
      const raw = window.localStorage.getItem(SEEN_KEY)
      const seen: string[] = raw ? JSON.parse(raw) : []
      if (!seen.includes(term)) seen.push(term)
      window.localStorage.setItem(SEEN_KEY, JSON.stringify(seen))
    } catch {
      /* ignore */
    }
  }

  if (dismissed) return null

  return (
    <span className="relative inline-flex align-middle">
      <button
        type="button"
        aria-label={'What is ' + term + '?'}
        onClick={() => setOpen((v) => !v)}
        className="mx-1 inline-flex size-4 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground ring-1 ring-border hover:bg-secondary"
      >
        ?
      </button>
      {open && (
        <span className="absolute start-0 top-5 z-30 block w-60 rounded-xl bg-popover p-3 text-[12px] leading-relaxed text-popover-foreground shadow-lg ring-1 ring-border">
          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{term}</span>
          {children}
          <button type="button" onClick={hide} className="mt-2 block text-[11px] font-medium underline">
            Got it
          </button>
        </span>
      )}
    </span>
  )
}
