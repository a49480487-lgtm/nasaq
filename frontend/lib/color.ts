export type RGB = { r: number; g: number; b: number }
export type Lab = { L: number; a: number; b: number }

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const n = Number.parseInt(full, 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

export function rgbToHex({ r, g, b }: RGB): string {
  const h = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase()
}

export function isValidHex(hex: string) {
  return /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.test(hex.trim())
}

export function normalizeHex(hex: string) {
  return rgbToHex(hexToRgb(hex.trim()))
}

const toLinear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}
const fromLinear = (v: number) => {
  const c = clamp01(v)
  return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
}

const WHITE = { x: 0.95047, y: 1, z: 1.08883 }
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116)
const fInv = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27))

export function linearRgbToLab(r: number, g: number, b: number): Lab {
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / WHITE.x
  const y = (0.2126729 * r + 0.7151522 * g + 0.072175 * b) / WHITE.y
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / WHITE.z
  const fx = f(x)
  const fy = f(y)
  const fz = f(z)
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) }
}

export function linearRgbToHex(r: number, g: number, b: number) {
  return rgbToHex({ r: fromLinear(r), g: fromLinear(g), b: fromLinear(b) })
}

export function hexToLab(hex: string): Lab {
  const { r, g, b } = hexToRgb(hex)
  return linearRgbToLab(toLinear(r), toLinear(g), toLinear(b))
}

export function labToHex({ L, a, b }: Lab): string {
  const fy = (L + 16) / 116
  const fx = fy + a / 500
  const fz = fy - b / 200
  const x = fInv(fx) * WHITE.x
  const y = fInv(fy) * WHITE.y
  const z = fInv(fz) * WHITE.z
  const r = 3.2404542 * x - 1.5371385 * y - 0.4985314 * z
  const g = -0.969266 * x + 1.8760108 * y + 0.041556 * z
  const bl = 0.0556434 * x - 0.2040259 * y + 1.0572252 * z
  return linearRgbToHex(r, g, bl)
}

const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

/** CIEDE2000 colour difference (kL = kC = kH = 1). */
export function deltaE2000(lab1: Lab, lab2: Lab): number {
  const { L: L1, a: a1, b: b1 } = lab1
  const { L: L2, a: a2, b: b2 } = lab2
  const avgL = (L1 + L2) / 2
  const C1 = Math.hypot(a1, b1)
  const C2 = Math.hypot(a2, b2)
  const avgC = (C1 + C2) / 2
  const G = 0.5 * (1 - Math.sqrt(avgC ** 7 / (avgC ** 7 + 25 ** 7)))
  const a1p = a1 * (1 + G)
  const a2p = a2 * (1 + G)
  const C1p = Math.hypot(a1p, b1)
  const C2p = Math.hypot(a2p, b2)
  const avgCp = (C1p + C2p) / 2
  const hue = (b: number, a: number) => {
    if (a === 0 && b === 0) return 0
    const h = deg(Math.atan2(b, a))
    return h < 0 ? h + 360 : h
  }
  const h1p = hue(b1, a1p)
  const h2p = hue(b2, a2p)

  let dhp = h2p - h1p
  if (C1p * C2p === 0) dhp = 0
  else if (dhp > 180) dhp -= 360
  else if (dhp < -180) dhp += 360

  const dLp = L2 - L1
  const dCp = C2p - C1p
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(rad(dhp / 2))

  let avgHp: number
  if (C1p * C2p === 0) avgHp = h1p + h2p
  else if (Math.abs(h1p - h2p) <= 180) avgHp = (h1p + h2p) / 2
  else avgHp = h1p + h2p < 360 ? (h1p + h2p + 360) / 2 : (h1p + h2p - 360) / 2

  const T =
    1 -
    0.17 * Math.cos(rad(avgHp - 30)) +
    0.24 * Math.cos(rad(2 * avgHp)) +
    0.32 * Math.cos(rad(3 * avgHp + 6)) -
    0.2 * Math.cos(rad(4 * avgHp - 63))
  const dTheta = 30 * Math.exp(-(((avgHp - 275) / 25) ** 2))
  const Rc = 2 * Math.sqrt(avgCp ** 7 / (avgCp ** 7 + 25 ** 7))
  const Sl = 1 + (0.015 * (avgL - 50) ** 2) / Math.sqrt(20 + (avgL - 50) ** 2)
  const Sc = 1 + 0.045 * avgCp
  const Sh = 1 + 0.015 * avgCp * T
  const Rt = -Math.sin(rad(2 * dTheta)) * Rc

  return Math.sqrt(
    (dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh),
  )
}

export function formatLab(lab: Lab) {
  return `L*\u00a0${lab.L.toFixed(1)}  a*\u00a0${lab.a.toFixed(1)}  b*\u00a0${lab.b.toFixed(1)}`
}

/** Grading for ΔE00 against the tolerance in force, so the label never contradicts the number. */
export function gradeDeltaE(
  de: number,
  tolerance = 1,
): { label: string; tone: 'success' | 'warning' | 'destructive' } {
  const tol = tolerance > 0 ? tolerance : 1
  if (de <= tol) return { label: 'Within tolerance', tone: 'success' }
  if (de <= tol * 2) return { label: 'Just outside tolerance', tone: 'warning' }
  return { label: 'Outside tolerance', tone: 'destructive' }
}
