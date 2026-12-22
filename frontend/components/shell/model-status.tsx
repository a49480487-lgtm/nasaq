'use client'

import { useEffect, useState } from 'react'

type State = { dot: string; text: string }

export function ModelStatus() {
  const [state, setState] = useState<State>({ dot: 'bg-muted-foreground', text: 'Checking model…' })

  useEffect(() => {
    let alive = true
    const check = () =>
      fetch('/api/health', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((j) => {
          if (!alive) return
          setState(
            j.trained_model_loaded
              ? { dot: 'bg-success', text: 'Hybrid model · Online' }
              : { dot: 'bg-warning', text: 'Physics mock · no trained model' },
          )
        })
        .catch(() => alive && setState({ dot: 'bg-destructive', text: 'Backend offline' }))
    check()
    const t = setInterval(check, 15000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])

  return (
    <div className="hidden items-center gap-2 rounded-full bg-white/55 px-3 py-1.5 text-[11px] text-muted-foreground ring-1 ring-white/60 backdrop-blur-[18px] md:flex dark:bg-white/8 dark:ring-white/10">
      <span className={`size-1.5 rounded-full ${state.dot}`} aria-hidden="true" />
      {state.text}
    </div>
  )
}
