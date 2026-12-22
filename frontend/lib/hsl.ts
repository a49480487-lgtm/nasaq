/** HSL helpers for the colour picker. h: 0-360, s and l: 0-100. */
export type HSL = { h: number; s: number; l: number }

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function hslToHex({ h, s, l }: HSL): string {
  const S = clamp(s, 0, 100) / 100
  const L = clamp(l, 0, 100) / 100
  const H = ((h % 360) + 360) % 360
  const k = (n: number) => (n + H / 30) % 12
  const a = S * Math.min(L, 1 - L)
  const f = (n: number) => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const to = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0')
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`.toUpperCase()
}

/** `keepHue` is used for greys (s = 0), where the hue is undefined and would otherwise jump to 0. */
export function hexToHsl(hex: string, keepHue = 0): HSL {
  const h6 = hex.replace('#', '')
  const r = parseInt(h6.slice(0, 2), 16) / 255
  const g = parseInt(h6.slice(2, 4), 16) / 255
  const b = parseInt(h6.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return { h: keepHue, s: 0, l: l * 100 }
  const s = d / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return { h: (h * 60 + 360) % 360, s: s * 100, l: l * 100 }
}
