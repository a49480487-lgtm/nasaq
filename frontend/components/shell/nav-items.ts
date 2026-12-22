import { Activity, BrainCircuit, FlaskConical, History, LayoutDashboard, Palette, Pipette, Ruler, Sparkles } from 'lucide-react'

export const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', labelAr: 'لوحة المتابعة', icon: LayoutDashboard },
  { href: '/start', label: 'Guided match', labelAr: 'مطابقة موجّهة', icon: Sparkles },
  { href: '/cotton', label: 'Cotton Color Studio', labelAr: 'استوديو ألوان القطن', icon: Palette },
  { href: '/recommend', label: 'Color Recommendation', labelAr: 'توصية اللون', icon: Pipette },
  { href: '/dyes', label: 'Dyes & Prices', labelAr: 'الأصباغ والأسعار', icon: FlaskConical },
  { href: '/history', label: 'History', labelAr: 'السجل', icon: History },
  { href: '/fabric', label: 'Fabric Properties', labelAr: 'خصائص القماش', icon: Ruler },
  { href: '/raman', label: 'Raman Analysis', labelAr: 'تحليل رامان', icon: Activity },
  { href: '/model', label: 'Model Information', labelAr: 'معلومات النموذج', icon: BrainCircuit },
] as const
