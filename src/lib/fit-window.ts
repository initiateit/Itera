import { currentMonitor, getCurrentWindow, LogicalSize } from '@tauri-apps/api/window'

let fitted = false

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

/** Resolves after the next window resize has been laid out, or after `ms`. */
const afterResize = (ms = 400) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer)
      window.removeEventListener('resize', onResize)
      void nextFrame().then(resolve)
    }
    const onResize = () => done()
    const timer = setTimeout(done, ms)
    window.addEventListener('resize', onResize)
  })

/**
 * Once per app start, widen the window until the board has no horizontal
 * scrollbar. It measures what actually overflows `el` after layout, so a
 * vertical scrollbar (swimlanes) and display-scaling rounding are both
 * covered, and re-checks after each resize. If the board is wider than the
 * screen, the window is maximized instead: the most that fits.
 */
export async function fitWindowToContent(el: HTMLElement) {
  if (fitted) return
  fitted = true

  const win = getCurrentWindow()
  if (await win.isMaximized()) return

  // Measure once the fonts and the first layout have settled.
  await document.fonts.ready
  await nextFrame()
  await nextFrame()

  const monitor = await currentMonitor()
  const scale = monitor?.scaleFactor ?? (await win.scaleFactor())

  for (let attempt = 0; attempt < 3; attempt++) {
    const overflow = el.scrollWidth - el.clientWidth
    if (overflow <= 0) return

    const inner = await win.innerSize()
    const outer = await win.outerSize()
    // The native frame (if any) around the viewport, in logical pixels.
    const frame = Math.max(outer.width - inner.width, 0) / scale
    const maxInner = monitor
      ? monitor.workArea.size.width / scale - frame
      : Number.POSITIVE_INFINITY

    const wanted = Math.ceil(inner.width / scale + overflow)
    if (wanted > maxInner) {
      await win.maximize()
      return
    }

    // setSize takes the inner (viewport) size.
    await win.setSize(new LogicalSize(wanted, inner.height / scale))
    await win.center()
    await afterResize()
  }
}
