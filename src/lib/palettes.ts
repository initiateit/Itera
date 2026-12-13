// Park UI color palettes registered in panda.config.ts. Kept free of imports so
// the Panda config can load it.

export const paletteNames = [
  'gray',
  'mint',
  'red',
  'orange',
  'amber',
  'yellow',
  'green',
  'teal',
  'cyan',
  'blue',
  'indigo',
  'purple',
  'pink',
] as const

export type Palette = (typeof paletteNames)[number]

/** A colour picked in Settings: a named palette, or any custom "#rrggbb". */
export type ColorChoice = Palette | `#${string}`

export const isPalette = (c: unknown): c is Palette =>
  typeof c === 'string' && (paletteNames as readonly string[]).includes(c)

export const isCustomColor = (c: unknown): c is `#${string}` =>
  typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)

export const isColorChoice = (c: unknown): c is ColorChoice => isPalette(c) || isCustomColor(c)

/** The `colorPalette` for a choice; a custom colour rides on gray, overridden by `paletteStyle`. */
export const paletteName = (c: ColorChoice): Palette => (isPalette(c) ? c : 'gray')

const mix = (hex: string, pct: number, base = 'transparent') =>
  `color-mix(in oklab, ${hex} ${pct}%, ${base})`

/** Black or white, whichever reads better on the colour. */
const contrastText = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16)
  const lin = (v: number) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const l = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  return l > 0.36 ? '#000000' : '#ffffff'
}

/**
 * For a custom colour, the `colorPalette` variables the recipes read (badge
 * variants and so on), derived from the one colour. Text is mixed toward the
 * theme's foreground so it stays readable in light and dark mode.
 */
export const paletteStyle = (c: ColorChoice): Record<string, string> | undefined => {
  if (!isCustomColor(c)) return undefined
  const fg = mix(c, 60, 'var(--colors-fg-default)')
  const p = '--colors-color-palette'
  return {
    [`${p}-solid-bg`]: c,
    [`${p}-solid-bg-hover`]: mix(c, 88, '#000000'),
    [`${p}-solid-fg`]: contrastText(c),
    [`${p}-subtle-bg`]: mix(c, 16),
    [`${p}-subtle-bg-hover`]: mix(c, 22),
    [`${p}-subtle-bg-active`]: mix(c, 28),
    [`${p}-subtle-fg`]: fg,
    [`${p}-surface-bg`]: mix(c, 8),
    [`${p}-surface-bg-hover`]: mix(c, 12),
    [`${p}-surface-bg-active`]: mix(c, 16),
    [`${p}-surface-border`]: mix(c, 40),
    [`${p}-surface-border-hover`]: mix(c, 50),
    [`${p}-surface-fg`]: fg,
    [`${p}-outline-bg-hover`]: mix(c, 8),
    [`${p}-outline-bg-active`]: mix(c, 14),
    [`${p}-outline-border`]: mix(c, 55),
    [`${p}-outline-fg`]: fg,
    [`${p}-plain-bg-hover`]: mix(c, 14),
    [`${p}-plain-bg-active`]: mix(c, 20),
    [`${p}-plain-fg`]: fg,
  }
}

/** Projects v2 single-select option colors map one-to-one onto palettes. */
export const optionPalette = (color: string | null | undefined): Palette => {
  switch (color) {
    case 'BLUE':
      return 'blue'
    case 'GREEN':
      return 'green'
    case 'YELLOW':
      return 'yellow'
    case 'ORANGE':
      return 'orange'
    case 'RED':
      return 'red'
    case 'PINK':
      return 'pink'
    case 'PURPLE':
      return 'purple'
    default:
      return 'gray'
  }
}

// Hue (degrees) at the center of each chromatic palette.
const hues: [Palette, number][] = [
  ['red', 0],
  ['orange', 25],
  ['amber', 40],
  ['yellow', 55],
  ['green', 130],
  ['teal', 170],
  ['cyan', 190],
  ['blue', 210],
  ['indigo', 235],
  ['purple', 275],
  ['pink', 325],
]

/** Nearest palette to a GitHub label's hex color (e.g. "d73a4a"). */
export const labelPalette = (hex: string): Palette => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return 'gray'
  const n = Number.parseInt(m[1], 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  const l = (max + min) / 2
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  if (s < 0.18 || l < 0.08 || l > 0.95) return 'gray'
  let h: number
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  h = (h * 60 + 360) % 360
  let best: Palette = 'gray'
  let bestDist = Infinity
  for (const [name, center] of hues) {
    const dist = Math.min(Math.abs(h - center), 360 - Math.abs(h - center))
    if (dist < bestDist) {
      bestDist = dist
      best = name
    }
  }
  return best
}
