/* @refresh reload */
// First: renames the old `kanban.*` storage keys before any module reads them.
import './lib/migrate-storage'
import { render } from 'solid-js/web'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/outfit/index.css'
import './index.css'
import App from './App'
import { initPrefs } from './lib/prefs'
import { initTheme } from './lib/theme'

// Before the first render, so the page never paints in the wrong theme or font.
initTheme()
initPrefs()

render(() => <App />, document.getElementById('root') as HTMLElement)
