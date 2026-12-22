'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { loadState, saveState } from '@/lib/api'
import { INITIAL_DYES, pricesFromDyes, type Dye, type HistoryEntry, type HistoryStatus } from '@/lib/sample-data'
import type { Prices } from '@/lib/model'

type Store = {
  dyes: Dye[]
  prices: Prices
  history: HistoryEntry[]
  upsertDye: (dye: Dye) => void
  removeDye: (id: string) => void
  addHistory: (entry: HistoryEntry) => void
  setHistoryStatus: (id: string, status: HistoryStatus) => void
}

const StoreContext = createContext<Store | null>(null)

/** Dyes and history live in the signed-in user's account (backend /api/state/*), not in the browser. */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [dyes, setDyes] = useState<Dye[]>(INITIAL_DYES)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const loaded = useRef(false)

  useEffect(() => {
    Promise.all([loadState<Dye[]>('dyes'), loadState<HistoryEntry[]>('history')])
      .then(([d, h]) => {
        if (d) setDyes(d)
        if (h) setHistory(h)
        loaded.current = true
        setReady(true)
      })
      .catch((e) => setFailed(e instanceof Error ? e.message : 'Could not load your workspace'))
  }, [])

  useEffect(() => {
    if (!loaded.current) return
    const t = setTimeout(() => saveState('dyes', dyes).catch(() => null), 500)
    return () => clearTimeout(t)
  }, [dyes])
  useEffect(() => {
    if (!loaded.current) return
    const t = setTimeout(() => saveState('history', history).catch(() => null), 500)
    return () => clearTimeout(t)
  }, [history])

  const upsertDye = useCallback((dye: Dye) => {
    setDyes((prev) => (prev.some((d) => d.id === dye.id) ? prev.map((d) => (d.id === dye.id ? dye : d)) : [...prev, dye]))
  }, [])
  const removeDye = useCallback((id: string) => setDyes((prev) => prev.filter((d) => d.id !== id)), [])
  const addHistory = useCallback((entry: HistoryEntry) => setHistory((prev) => [entry, ...prev]), [])
  const setHistoryStatus = useCallback(
    (id: string, status: HistoryStatus) => setHistory((prev) => prev.map((h) => (h.id === id ? { ...h, status } : h))),
    [],
  )

  const value = useMemo(
    () => ({ dyes, prices: pricesFromDyes(dyes), history, upsertDye, removeDye, addHistory, setHistoryStatus }),
    [dyes, history, upsertDye, removeDye, addHistory, setHistoryStatus],
  )

  if (failed)
    return (
      <div className="flex min-h-svh items-center justify-center p-6 text-center text-sm text-muted-foreground" role="alert">
        {failed}. Is the backend running?
      </div>
    )
  if (!ready)
    return (
      <div className="flex min-h-svh items-center justify-center gap-2 text-sm text-muted-foreground" aria-live="polite">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading your workspace…
      </div>
    )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used within StoreProvider')
  return ctx
}
