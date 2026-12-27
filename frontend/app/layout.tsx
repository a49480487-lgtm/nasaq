import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Geist_Mono, Cormorant_Garamond, Urbanist } from 'next/font/google'
import { ThemeProvider } from '@/components/theme-provider'
import { LanguageProvider } from '@/components/lang-provider'
import { ArabicPage } from '@/components/arabic-page'
import './globals.css'

const urbanist = Urbanist({ subsets: ['latin'], variable: '--font-urbanist', weight: ['400', '500', '600', '700'] })
const brandFont = Cormorant_Garamond({ subsets: ['latin'], variable: '--font-brand', weight: ['600'], style: ['italic'] })
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' })

export const metadata: Metadata = {
  title: {
    default: 'Nasaq',
    template: '%s · Nasaq',
  },
  description:
    'ML-driven dye formulation platform for textile mills: predict shades, optimize recipes for Delta E 2000 and cost.',
  generator: 'v0.app',
  icons: {
    icon: [
      { url: '/icon-light-32x32.png', media: '(prefers-color-scheme: light)' },
      { url: '/icon-dark-32x32.png', media: '(prefers-color-scheme: dark)' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ddd5ce' },
    { media: '(prefers-color-scheme: dark)', color: '#1a1715' },
  ],
}

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('tci.theme');if(t!=='dark'&&t!=='light'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}if(t==='dark'){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}document.documentElement.style.colorScheme=t;}catch(e){}})();`

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${urbanist.variable} ${geistMono.variable} ${brandFont.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="antialiased">
        <LanguageProvider>
          <ArabicPage />
          <ThemeProvider>{children}</ThemeProvider>
        </LanguageProvider>
        {process.env.VERCEL === '1' && <Analytics />}
      </body>
    </html>
  )
}
