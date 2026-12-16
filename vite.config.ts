import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import solid from 'vite-plugin-solid'
// @ts-expect-error: a plain Node script, no type declarations
import { BRAND_DIR, buildIcons } from './scripts/build-icons.mjs'

const host = process.env.TAURI_DEV_HOST

// While the dev server runs, a change to an SVG in brand/ (or a hand-made PNG
// such as brand/24x24.png) rebuilds the icons.
// `tauri dev` sees src-tauri/icons change and rebuilds the app with them.
const brandIcons = (): Plugin => ({
  name: 'itera-brand-icons',
  apply: 'serve',
  configureServer(server) {
    const brand = BRAND_DIR.replaceAll('\\', '/').toLowerCase()
    const onChange = (file: string) => {
      const path = file.replaceAll('\\', '/').toLowerCase()
      if (!path.startsWith(brand + '/') || !/\.(svg|png)$/.test(path)) return
      try {
        buildIcons({ log: (msg: string) => server.config.logger.info(msg, { timestamp: true }) })
      } catch (e) {
        server.config.logger.error(`icons: ${(e as Error).message}`, { timestamp: true })
      }
    }
    server.watcher.on('change', onChange)
    server.watcher.on('add', onChange)
  },
})

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [solid(), brandIcons()],
  // solid-markdown ships Solid source, so Vite does not pre-bundle it, and its
  // parser chain pulls in CommonJS packages the dev server cannot serve as ESM.
  optimizeDeps: {
    include: [
      'solid-markdown > micromark > debug',
      'solid-markdown > unified > extend',
      'solid-markdown > style-to-object',
    ],
  },
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./src', import.meta.url)),
      'styled-system': fileURLToPath(new URL('./styled-system', import.meta.url)),
    },
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: 'ws', host, port: 1421 } : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ['**/src-tauri/**'],
    },
  },
}))
