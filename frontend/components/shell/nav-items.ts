import { Activity, BrainCircuit, FlaskConical, History, LayoutDashboard, Palette, Pipette, Ruler, Sparkles } from 'lucide-react'

export const NAV_ITEMS = [
  { group: 'main', href: '/', label: 'Dashboard', labelAr: 'لوحة المتابعة', icon: LayoutDashboard },
  { group: 'main', href: '/start', label: 'Guided match', labelAr: 'مطابقة موجّهة', icon: Sparkles },
  { group: 'data', href: '/cotton', label: 'Cotton Color Studio', labelAr: 'استوديو ألوان القطن', icon: Palette },
  { group: 'main', href: '/recommend', label: 'Color Recommendation', labelAr: 'توصية اللون', icon: Pipette },
  { group: 'data', href: '/dyes', label: 'Dyes & Prices', labelAr: 'الأصباغ والأسعار', icon: FlaskConical },
  { group: 'data', href: '/history', label: 'History', labelAr: 'السجل', icon: History },
  { group: 'main', href: '/lab', label: 'Factory lab', labelAr: 'معمل المصنع', icon: FlaskConical },
  { group: 'lab', href: '/fabric', label: 'Fabric Properties', labelAr: 'خصائص القماش', icon: Ruler },
  { group: 'lab', href: '/raman', label: 'Raman Analysis', labelAr: 'تحليل رامان', icon: Activity },
  { group: 'lab', href: '/model', label: 'Model Information', labelAr: 'معلومات النموذج', icon: BrainCircuit },
] as const

export const NAV_GROUPS = [
  { id: 'main', label: 'Color matching', labelAr: 'مطابقة اللون' },
  { id: 'data', label: 'My data', labelAr: 'بياناتي' },
  { id: 'lab', label: 'Lab tools', labelAr: 'أدوات المعمل' },
] as const
