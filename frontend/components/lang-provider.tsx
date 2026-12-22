'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

export type Lang = 'en' | 'ar'

type Ctx = { lang: Lang; setLang: (l: Lang) => void; dir: 'ltr' | 'rtl'; t: (en: string, ar: string) => string }

const LanguageContext = createContext<Ctx>({ lang: 'en', setLang: () => {}, dir: 'ltr', t: (en) => en })

const KEY = 'nasaq.lang'

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en')

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(KEY) as Lang | null
      if (saved === 'ar' || saved === 'en') setLangState(saved)
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    const dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.lang = lang
    document.documentElement.dir = dir
  }, [lang])

  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    try {
      window.localStorage.setItem(KEY, l)
    } catch {
      /* ignore */
    }
  }, [])

  const value = useMemo<Ctx>(
    () => ({ lang, setLang, dir: lang === 'ar' ? 'rtl' : 'ltr', t: (en, ar) => (lang === 'ar' ? ar : en) }),
    [lang, setLang],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLang() {
  return useContext(LanguageContext)
}
