// Builds the app's icons and favicon from the SVGs in brand/.
//
// The square SVG there is the app icon, whatever it is named; a wide one (the
// wordmark) is left alone. From it this writes every file in src-tauri/icons
// and public/favicon.svg. A file is only written when its bytes change, so
// running this before every dev or build run does not make cargo rebuild.
//
// icon.ico has a frame at each size Windows asks for (taskbar, title bar,
// Explorer, at every display scale), each rendered from the SVG at that size.
// In frames up to 64 px the bars, the tile and its panel are snapped to whole
// pixels (a hairline highlight becomes one crisp pixel), so edges stay sharp
// instead of greying across two pixels.
//
// A PNG in brand/ named for its size (24x24.png, as Illustrator exports it)
// replaces the render at that size, for frames drawn by hand.
//
// Run with `npm run icons`; `npm run dev` and `npm run build` run it first, and
// the Vite dev server runs it again whenever a file in brand/ changes.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const BRAND_DIR = join(ROOT, 'brand')
const ICONS = join(ROOT, 'src-tauri', 'icons')

// 46 is the taskbar icon size the app asks Windows for (TASKBAR_ICON_PX in
// src-tauri/src/lib.rs): an exact frame there means nothing is rescaled.
const ICO_SIZES = [16, 20, 24, 30, 32, 36, 40, 46, 48, 60, 64, 72, 80, 96, 128, 256]
const SNAP_UP_TO = 64

const PNGS = {
  '32x32.png': 32,
  '64x64.png': 64,
  '128x128.png': 128,
  '128x128@2x.png': 256,
  'icon.png': 512,
  'Square30x30Logo.png': 30,
  'Square44x44Logo.png': 44,
  'Square71x71Logo.png': 71,
  'Square89x89Logo.png': 89,
  'Square107x107Logo.png': 107,
  'Square142x142Logo.png': 142,
  'Square150x150Logo.png': 150,
  'Square284x284Logo.png': 284,
  'Square310x310Logo.png': 310,
  'StoreLogo.png': 50,
}

const ICNS = [
  ['icp4', 16], ['icp5', 32], ['icp6', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512],
  ['ic11', 32], ['ic12', 64], ['ic13', 256], ['ic14', 512], ['ic10', 1024],
]

/** The square SVG in brand/: the app icon. */
export function findMark() {
  const found = readdirSync(BRAND_DIR)
    .filter((f) => f.toLowerCase().endsWith('.svg'))
    .map((f) => {
      const svg = readFileSync(join(BRAND_DIR, f), 'utf8')
      const m = svg.match(/viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/)
      return m && { file: f, svg, w: +m[1], h: +m[2] }
    })
    .filter((v) => v && Math.abs(v.w - v.h) / Math.max(v.w, v.h) < 0.01)
  if (found.length !== 1) {
    const names = found.map((v) => v.file).join(', ') || 'none'
    throw new Error(`brand/ needs exactly one square SVG for the app icon, found: ${names}`)
  }
  return found[0]
}

const num = (tag, attr) => {
  const m = tag.match(new RegExp(`\\s${attr}="(-?[\\d.]+)"`))
  return m ? Number(m[1]) : 0
}
const setAttrs = (tag, attrs) =>
  Object.entries(attrs).reduce((t, [k, v]) => {
    const value = `${k}="${+v.toFixed(4)}"`
    return new RegExp(`\\s${k}="[^"]*"`).test(t)
      ? t.replace(new RegExp(`(\\s)${k}="[^"]*"`), `$1${value}`)
      : t.replace(/^<rect/, `<rect ${value}`)
  }, tag)

const geometry = (tag) => ['x', 'y', 'width', 'height', 'rx'].map((a) => num(tag, a)).join(',')

/**
 * A fill cut to exactly the shape of the clip around it (the tile's base
 * colour, inside the tile's clip) is grown to the whole canvas, so the clip
 * alone makes the edge. Otherwise its anti-aliased edge pixels are half
 * transparent, and a blend layer above it (colour burn) composites onto that
 * as a dark rim, which Illustrator's preview does not show.
 */
export function bleedClippedFills(svg, view) {
  const clips = new Set(
    [...svg.matchAll(/<clipPath\b[^>]*>([\s\S]*?)<\/clipPath>/g)].flatMap((m) =>
      [...m[1].matchAll(/<rect\b[^>]*\/>/g)].map((r) => geometry(r[0])),
    ),
  )
  return svg.replace(/<rect\b[^>]*\/>/g, (tag, at) => {
    const inClip = svg.lastIndexOf('<clipPath', at) > svg.lastIndexOf('</clipPath>', at)
    if (inClip || !clips.has(geometry(tag))) return tag
    return setAttrs(tag.replace(/\s(rx|ry)="[^"]*"/g, ''), { x: 0, y: 0, width: view, height: view })
  })
}

/** Stroke width of a rect, from its own attribute or its class rules in the <style> block. */
function strokeOf(svg, tag) {
  const own = tag.match(/\sstroke-width="([\d.]+)/)
  if (own) return Number(own[1])
  const classes = tag.match(/\sclass="([^"]+)"/)?.[1].split(/\s+/) ?? []
  let width = 0
  for (const rule of svg.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const selectors = rule[1].split(',').map((x) => x.trim())
    if (!classes.some((c) => selectors.includes(`.${c}`))) continue
    const sw = rule[2].match(/stroke-width:\s*([\d.]+)/)
    if (sw) width = Number(sw[1])
  }
  return width
}

/**
 * The shapes to snap to the pixel grid. Bars are tall, narrow shapes (rects
 * or paths), each with its x range; every other rect is a box (the tile, its
 * inner panel, their clip paths).
 */
export function findShapes(svg, view) {
  const bars = []
  const boxes = []
  for (const m of svg.matchAll(/<(rect|path)\b[^>]*\/>/g)) {
    const tag = m[0]
    let a, b, top, bottom
    if (m[1] === 'rect') {
      a = num(tag, 'x')
      b = a + num(tag, 'width')
      top = num(tag, 'y')
      bottom = top + num(tag, 'height')
    } else {
      const d = tag.match(/\sd="([^"]+)"/)?.[1] ?? ''
      // Only absolute, straight-edged paths can be measured this simply.
      if (/[a-z]/.test(d.replace(/e-?\d/gi, ''))) continue
      const nums = d.match(/-?\d*\.?\d+(?:e-?\d+)?/gi)?.map(Number) ?? []
      const xs = nums.filter((_, i) => i % 2 === 0)
      const ys = nums.filter((_, i) => i % 2 === 1)
      a = Math.min(...xs)
      b = Math.max(...xs)
      top = Math.min(...ys)
      bottom = Math.max(...ys)
    }
    const w = b - a
    const h = bottom - top
    if (w > 0 && w < view * 0.25 && h > w * 1.5) {
      bars.push({ tag, rect: m[1] === 'rect', a, w, c: (a + b) / 2, top, bottom })
    } else if (m[1] === 'rect' && w > 0 && h > 0) {
      boxes.push({ tag, a, b, top, bottom, stroke: strokeOf(svg, tag) })
    }
  }
  return { bars: bars.sort((p, q) => p.a - q.a), boxes }
}

/**
 * The SVG redrawn for `size` px, so its edges land on whole pixels instead of
 * greying across two. Bars keep one width and an even pitch, their tops and
 * ends on the grid; boxes have every edge on the grid. A thin stroke (an
 * inset highlight) becomes exactly one pixel, centred on a pixel row, so it
 * reads as a crisp line rather than a smudge.
 */
export function snapped(svg, view, { bars, boxes }, size) {
  const s = size / view
  const px = (v) => Math.round(v * s) / s
  let doc = svg
  if (bars.length) {
    const width = Math.max(1, Math.round(bars[0].w * s))
    const left0 = Math.round(bars[0].c * s - width / 2)
    for (const bar of bars) {
      const left = (left0 + Math.round((bar.c - bars[0].c) * s)) / s
      if (bar.rect) {
        const top = px(bar.top)
        const r = Math.min(num(bar.tag, 'rx'), width / s / 2)
        const attrs = { x: left, y: top, width: width / s, height: px(bar.bottom) - top }
        if (num(bar.tag, 'rx')) Object.assign(attrs, { rx: r, ry: r })
        doc = doc.replace(bar.tag, setAttrs(bar.tag, attrs))
      } else {
        const k = width / (s * bar.w)
        const tx = left - bar.a * k
        doc = doc.replace(bar.tag, bar.tag.replace('<path', `<path transform="matrix(${k} 0 0 1 ${tx} 0)"`))
      }
    }
  }
  for (const box of boxes) {
    // A hairline stroke sits on the middle of a pixel; anything else on its edge.
    const hair = box.stroke > 0 && box.stroke * s < 1.5
    const off = hair ? 0.5 / s : 0
    const x = px(box.a - off) + off
    const y = px(box.top - off) + off
    const attrs = { x, y, width: px(box.b - off) + off - x, height: px(box.bottom - off) + off - y }
    let tag = setAttrs(box.tag, attrs)
    // Below 24 px a highlight ring only crowds the bars: leave it out.
    const stroke = size < 24 ? 'stroke:none' : `stroke-width:${+(1 / s).toFixed(4)}px`
    if (hair) tag = tag.replace(/^<rect/, `<rect style="${stroke}"`)
    doc = doc.replace(box.tag, tag)
  }
  return doc
}

const render = (svg, size) => new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng()

function ico(frames) {
  const head = Buffer.alloc(6 + 16 * frames.length)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(frames.length, 4)
  let offset = head.length
  frames.forEach(({ size, png }, i) => {
    const e = 6 + 16 * i
    head.writeUInt8(size % 256, e)
    head.writeUInt8(size % 256, e + 1)
    head.writeUInt16LE(1, e + 4)
    head.writeUInt16LE(32, e + 6)
    head.writeUInt32LE(png.length, e + 8)
    head.writeUInt32LE(offset, e + 12)
    offset += png.length
  })
  return Buffer.concat([head, ...frames.map((f) => f.png)])
}

function icns(pngAt) {
  const chunks = ICNS.map(([type, size]) => {
    const png = pngAt(size)
    const h = Buffer.alloc(8)
    h.write(type, 0, 'ascii')
    h.writeUInt32BE(png.length + 8, 4)
    return Buffer.concat([h, png])
  })
  const h = Buffer.alloc(8)
  h.write('icns', 0, 'ascii')
  h.writeUInt32BE(8 + chunks.reduce((n, c) => n + c.length, 0), 4)
  return Buffer.concat([h, ...chunks])
}

/** brand/<size>x<size>.png, if it exists. Throws if it is not a PNG of that size. */
function handMade(size) {
  const name = `${size}x${size}.png`
  const path = join(BRAND_DIR, name)
  if (!existsSync(path)) return null
  const png = readFileSync(path)
  const isPng = png.length > 24 && png.readUInt32BE(0) === 0x89504e47 && png.toString('ascii', 12, 16) === 'IHDR'
  if (!isPng) throw new Error(`brand/${name} is not a PNG`)
  const w = png.readUInt32BE(16)
  const h = png.readUInt32BE(20)
  if (w !== size || h !== size) throw new Error(`brand/${name} is ${w} x ${h}, not ${name.slice(0, -4)}`)
  return png
}

/** Writes `bytes` unless the file already holds them. Returns whether it wrote. */
function put(path, bytes) {
  const data = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes)
  if (existsSync(path) && readFileSync(path).equals(data)) return false
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data)
  return true
}

export function buildIcons({ log = console.log } = {}) {
  const mark = findMark()
  mark.svg = bleedClippedFills(mark.svg, mark.w)
  const shapes = findShapes(mark.svg, mark.w)
  const cache = new Map()
  const drawn = (size) => {
    if (!cache.has(size)) cache.set(size, render(mark.svg, size))
    return cache.get(size)
  }
  const used = []
  const own = (size) => {
    const png = handMade(size)
    if (png && !used.includes(size)) used.push(size)
    return png
  }
  const plain = (size) => own(size) ?? drawn(size)
  const sharp = (size) =>
    own(size) ?? (size <= SNAP_UP_TO ? render(snapped(mark.svg, mark.w, shapes, size), size) : drawn(size))

  const outputs = [
    [join(ICONS, 'icon.ico'), ico(ICO_SIZES.map((size) => ({ size, png: sharp(size) })))],
    [join(ICONS, 'icon.icns'), icns(plain)],
    ...Object.entries(PNGS).map(([name, size]) => [join(ICONS, name), sharp(size)]),
    [join(ROOT, 'public', 'favicon.svg'), mark.svg],
  ]
  const written = outputs.filter(([path, bytes]) => put(path, bytes)).length
  const hand = used.length ? `hand-made ${used.sort((a, b) => a - b).join(', ')} px; ` : ''
  log(`icons: brand/${mark.file}, ${hand}${shapes.bars.length} bars and ${shapes.boxes.length} boxes snapped; ${written} of ${outputs.length} files updated`)
  return written
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    buildIcons()
  } catch (e) {
    console.error(`icons: ${e.message}`)
    process.exit(1)
  }
}
