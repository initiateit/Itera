// Light / dark / follow-the-system appearance.
//
// Park UI's tokens carry both light and dark values; the `dark` class on <html>
// switches to the dark ones. The native window (title bar, and the background
// shown while resizing) is kept in step through the Tauri window API.

import { getCurrentWebview } from '@tauri-apps/api/webview'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { createRoot, createSignal } from 'solid-js'

export type ThemePreference = 'system' | 'light' | 'dark'
export type Theme = 'light' | 'dark'

// A UI preference, not a secret, so localStorage is fine.
const STORAGE_KEY = 'kanban.theme'

// The `canvas` token (neutral gray.1) for each theme, used as the native
// window background so it matches the page.
const CANVAS: Record<Theme, string> = { light: '#fcfcfc', dark: '#111111' }

const media = window.matchMedia('(prefers-color-scheme: dark)')

const readPreference = (): ThemePreference => {
  const saved = localStorage.getItem(STORAGE_KEY)
  return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system'
}

const { preference, theme, setPreference } = createRoot(() => {
  const [preference, setPreferenceSignal] = createSignal<ThemePreference>(readPreference())
  const [systemTheme, setSystemTheme] = createSignal<Theme>(media.matches ? 'dark' : 'light')
  const theme = (): Theme => {
    const p = preference()
    return p === 'system' ? systemTheme() : p
  }

  const setPreference = (p: ThemePreference) => {
    localStorage.setItem(STORAGE_KEY, p)
    setPreferenceSignal(p)
    applyTheme(theme())
    // An explicit choice also themes the native title bar; null follows the OS.
    void getCurrentWindow()
      .setTheme(p === 'system' ? null : p)
      .catch(() => {})
  }

  // Follow OS changes while the preference is "system".
  media.addEventListener('change', (e) => {
    setSystemTheme(e.matches ? 'dark' : 'light')
    if (preference() === 'system') applyTheme(theme())
  })

  return { preference, theme, setPreference }
})

/** Puts the page (and the native window background) in the given theme. */
function applyTheme(t: Theme) {
  const root = document.documentElement
  root.classList.toggle('dark', t === 'dark')
  root.classList.toggle('light', t === 'light')
  root.style.colorScheme = t
  void getCurrentWindow()
    .setBackgroundColor(CANVAS[t])
    .catch(() => {})
  void getCurrentWebview()
    .setBackgroundColor(CANVAS[t])
    .catch(() => {})
}

/** Applies the saved preference; call once before the first render. */
export function initTheme() {
  applyTheme(theme())
  const p = preference()
  if (p !== 'system')
    void getCurrentWindow()
      .setTheme(p)
      .catch(() => {})
}

const order: ThemePreference[] = ['system', 'light', 'dark']

/** System → Light → Dark → System. */
export const cycleThemePreference = () =>
  setPreference(order[(order.indexOf(preference()) + 1) % order.length])

export { preference as themePreference, theme as currentTheme, setPreference as setThemePreference }
