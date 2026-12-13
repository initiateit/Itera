// App preferences: font, window frame, how task details open, and local colour
// overrides. All of it stays on this machine (localStorage); nothing here is
// written to GitHub.

import { getCurrentWindow } from '@tauri-apps/api/window'
import { createEffect, createRoot } from 'solid-js'
import { createStore, reconcile } from 'solid-js/store'
import { type Token, token } from 'styled-system/tokens'
import { type ColorChoice, isColorChoice, isCustomColor, optionPalette } from './palettes'

export type DetailView = 'right' | 'left' | 'modal'

/** Board areas that can be tinted. */
export type Surface = 'board' | 'headers' | 'columns' | 'cards' | 'lanes'

export interface Prefs {
  /** A FONT_PRESETS id, or "custom" for `customFont`. */
  font: string
  /** A font family installed on this machine, e.g. "JetBrains Mono". */
  customFont: string
  /** Hide the system title bar; the app header becomes the title bar. */
  frameless: boolean
  detailView: DetailView
  /** Colour by single-select option id (Status, Tag, ...), replacing GitHub's colour. */
  optionColors: Record<string, ColorChoice>
  surfaces: Partial<Record<Surface, ColorChoice>>
  /** Name of the field whose value colours cards ("Tag"), or null. By name, so it carries across projects. */
  cardColorField: string | null
}

export const FONT_PRESETS = [
  // Empty stack: the theme's body font. The id predates Outfit; saved prefs use it.
  { id: 'system', label: 'Outfit (default)', stack: '' },
  { id: 'segoe', label: 'Segoe UI', stack: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif' },
  { id: 'inter', label: 'Inter', stack: '"Inter Variable", Inter, system-ui, sans-serif' },
  { id: 'humanist', label: 'Humanist', stack: 'Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", source-sans-pro, sans-serif' },
  { id: 'rounded', label: 'Rounded', stack: 'ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Comfortaa, Manjari, "Arial Rounded MT", "Arial Rounded MT Bold", Calibri, source-sans-pro, sans-serif' },
  { id: 'serif', label: 'Serif', stack: 'Charter, "Bitstream Charter", "Sitka Text", Cambria, Georgia, serif' },
  { id: 'mono', label: 'Monospace', stack: 'ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, Consolas, "DejaVu Sans Mono", monospace' },
] as const

export const SURFACES: { id: Surface; label: string; hint: string }[] = [
  { id: 'board', label: 'Board', hint: 'Background behind the columns' },
  { id: 'headers', label: 'Column headers', hint: 'Status row above the swimlanes' },
  { id: 'columns', label: 'Columns', hint: 'Card areas under each status' },
  { id: 'cards', label: 'Cards', hint: 'Task cards' },
  { id: 'lanes', label: 'Swimlanes', hint: 'Band behind each swimlane' },
]

const KEY = 'kanban.prefs'

const DEFAULTS: Prefs = {
  font: 'system',
  customFont: '',
  frameless: false,
  detailView: 'right',
  optionColors: {},
  surfaces: {},
  cardColorField: null,
}

/** Saved prefs merged over the defaults; anything unrecognised is dropped. */
function load(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>
    const palettes = (o: unknown) =>
      Object.fromEntries(
        Object.entries(typeof o === 'object' && o ? o : {}).filter(([, p]) => isColorChoice(p)),
      )
    return {
      font: typeof raw.font === 'string' ? raw.font : DEFAULTS.font,
      customFont: typeof raw.customFont === 'string' ? raw.customFont : '',
      frameless: raw.frameless === true,
      detailView: ['right', 'left', 'modal'].includes(raw.detailView as string)
        ? (raw.detailView as DetailView)
        : DEFAULTS.detailView,
      optionColors: palettes(raw.optionColors),
      surfaces: palettes(raw.surfaces),
      cardColorField: typeof raw.cardColorField === 'string' ? raw.cardColorField : null,
    }
  } catch {
    return { ...DEFAULTS }
  }
}

/** The CSS font stack for the current choice ('' = default). */
const fontStack = (p: Prefs) => {
  if (p.font === 'custom') {
    const name = p.customFont.trim().replace(/["\\]/g, '')
    return name ? `"${name}", system-ui, sans-serif` : ''
  }
  return FONT_PRESETS.find((f) => f.id === p.font)?.stack ?? ''
}

const { prefs, setPrefs } = createRoot(() => {
  const [prefs, setPrefs] = createStore<Prefs>(load())

  createEffect(() => localStorage.setItem(KEY, JSON.stringify(prefs)))

  // Panda's reset sets the page font from this variable.
  createEffect(() => {
    const stack = fontStack(prefs)
    const root = document.documentElement.style
    if (stack) root.setProperty('--global-font-body', stack)
    else root.removeProperty('--global-font-body')
  })

  createEffect(() => {
    const frameless = prefs.frameless
    const win = getCurrentWindow()
    // Undecorated windows lose their drop shadow on Windows unless asked for it.
    void win.setDecorations(!frameless).then(() => (frameless ? win.setShadow(true) : undefined))
  })

  return { prefs, setPrefs }
})

export { prefs, setPrefs }

/** Applies the saved preferences; call before the first render. */
export const initPrefs = () => prefs.font

/** The colour for a single-select option: the local override, else GitHub's colour. */
export const paletteFor = (option: { id: string; color: string }): ColorChoice =>
  prefs.optionColors[option.id] ?? optionPalette(option.color)

// Removing a key needs reconcile: setting an object in a store merges it.
export function setOptionColor(optionId: string, color: ColorChoice | null) {
  const next = { ...prefs.optionColors }
  if (color) next[optionId] = color
  else delete next[optionId]
  setPrefs('optionColors', reconcile(next))
}

export function setSurface(surface: Surface, color: ColorChoice | null) {
  const next = { ...prefs.surfaces }
  if (color) next[surface] = color
  else delete next[surface]
  setPrefs('surfaces', reconcile(next))
}

export function resetColors() {
  setPrefs('optionColors', reconcile({}))
  setPrefs('surfaces', reconcile({}))
}

// Shade used for each surface: opaque steps for the board, headers and cards
// (the headers are sticky, so lanes scroll under them), a translucent one for
// columns and lanes so they sit on either. `mix` is the custom-colour
// equivalent: how much of the colour, over the canvas or over nothing.
const SURFACE_SHADE: Record<Surface, { step: string; mix: number; opaque: boolean }> = {
  board: { step: '2', mix: 6, opaque: true },
  headers: { step: '3', mix: 12, opaque: true },
  columns: { step: 'a3', mix: 14, opaque: false },
  cards: { step: '2', mix: 6, opaque: true },
  lanes: { step: 'a2', mix: 8, opaque: false },
}

/**
 * Inline background for a tinted surface, or undefined to keep the theme's.
 * The colours are chosen at run time, so this uses the token's CSS variable
 * rather than a generated class.
 */
export const surfaceStyle = (surface: Surface) => {
  const color = prefs.surfaces[surface]
  if (!color) return undefined
  const shade = SURFACE_SHADE[surface]
  if (isCustomColor(color)) {
    const base = shade.opaque ? token.var('colors.canvas') : 'transparent'
    return { 'background-color': `color-mix(in oklab, ${color} ${shade.mix}%, ${base})` }
  }
  return { 'background-color': token.var(`colors.${color}.${shade.step}` as Token) }
}

/** CSS colour of a swatch: a palette's solid shade, or the custom colour itself. */
export const swatchColor = (color: ColorChoice) =>
  isCustomColor(color) ? color : token.var(`colors.${color}.9` as Token)
