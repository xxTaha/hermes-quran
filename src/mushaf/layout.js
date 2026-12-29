import { SURAH_COUNT } from '../core/config.js'
import { DEFAULT_FONT_SCALE, clampFontScale } from '../core/storage.js'
import { splitBasmalah, tokenizeAyah } from './text.js'

// ---------------------------------------------------------------------------------------------
// Mushaf layout engine + canvas word measurer. Pure functions; tested in tests/v05b.test.mjs.
// ---------------------------------------------------------------------------------------------
export const BOOK_FONT = 'system-ui,-apple-system,"SF Arabic","Geeza Pro",sans-serif'
export function makeMeasurer(fontPx, family = BOOK_FONT, doc = globalThis.document) {
  let c2d = null
  try { c2d = doc?.createElement?.('canvas')?.getContext?.('2d') ?? null } catch { c2d = null }
  if (c2d) c2d.font = `${fontPx}px ${family}`
  const cache = new Map()
  return (s) => {
    if (cache.has(s)) return cache.get(s)
    const w = c2d ? c2d.measureText(s).width : Array.from(s).length * fontPx * 0.5
    cache.set(s, w)
    return w
  }
}

const clampN = (lo, v, hi) => Math.max(lo, Math.min(hi, v))
export const SPREAD_MIN_W = 640
// Book geometry from the book panel's own size. panelH = Infinity when the panel is not height-bound.
export function bookFit(panelW, panelH, viewportH, fontScale = DEFAULT_FONT_SCALE) {
  const mode = panelW >= SPREAD_MIN_W ? 'spread' : 'single'
  const availH = Math.min(panelH, 0.8 * viewportH) - 80 // controls row + padding
  const W = clampN(260, Math.floor(Math.min(mode === 'spread' ? (panelW - 48) / 2 : panelW - 32, availH / 1.45)), 520)
  const H = Math.round(W * 1.45)
  const basePx = clampN(16, Math.round(W / 19), 26)
  const scale = clampFontScale(fontScale)
  const fontPx = scale === 1 ? basePx : clampN(13, Math.round(basePx * scale), 36)
  const lineH = Math.round(fontPx * 2.05)
  const padX = Math.round(W * 0.075)
  const padY = Math.round(W * 0.085)
  const lines = Math.floor((H - 2 * padY - 24) / lineH) // 24 = page-number footer
  return { mode, W, H, fontPx, lineH, padX, padY, lines, lineW: W - 2 * padX }
}

// Storage key `book` = { v: 1, open, surah?, ayah? }. Garbage -> { v: 1, open: false }.
export const readBook = (v) => {
  if (!v || typeof v !== 'object' || v.v !== 1) return { v: 1, open: false }
  const out = { v: 1, open: v.open === true }
  if (Number.isInteger(v.surah) && v.surah >= 1 && v.surah <= SURAH_COUNT) out.surah = v.surah
  if (Number.isInteger(v.ayah) && v.ayah >= 1) out.ayah = v.ayah
  return out
}

// Greedy line breaker. measure(str) -> px; ayahs = verified texts (index 0 = ayah 1).
// A 'head' line takes 2 slots (cartouche); basm and text take 1. Basmalah segs carry a: 0 (MP3Quran ayah 0).
export const FILL_MAX = 0.97
export const JUSTIFY_MIN = 0.7
export function layoutSurah({ ayahs, surah, measure, spaceW, markW, lineW, lines }) {
  const maxW = lineW * FILL_MAX
  const pages = []
  let page = { lines: [], slots: 0 }
  const ayahStart = []
  const spread = {} // ayah -> { page -> words }
  const push = (line, slots = 1) => {
    if (page.slots + slots > lines && page.lines.length) { pages.push(page); page = { lines: [], slots: 0 } }
    page.lines.push(slots > 1 ? { ...line, slots } : line)
    page.slots += slots
  }
  push({ kind: 'head', segs: [], justify: false }, 2)
  const { basm, rest } = splitBasmalah(surah, ayahs[0])
  if (basm) push({ kind: 'basm', segs: [{ a: 0, text: basm }], justify: false })
  // The last word of an ayah and its medallion are ONE unbreakable unit (glue), so a medallion never
  // starts a line. Its width = word + space + medallion.
  const items = []
  ayahs.forEach((text, i) => {
    const a = i + 1
    const toks = tokenizeAyah(i === 0 ? rest : text)
    toks.forEach((tok, k) => items.push(k < toks.length - 1 ? { a, text: tok, w: measure(tok) } : { a, text: tok, glue: true, w: measure(tok) + spaceW + markW }))
    if (!toks.length) items.push({ a, mark: true, w: markW })
  })
  let cur = []
  let width = 0
  const flush = (last) => {
    if (!cur.length) return
    const segs = []
    for (const it of cur) {
      const prev = segs[segs.length - 1]
      if (!it.mark && prev && !prev.mark && prev.a === it.a) prev.text += ` ${it.text}`
      else segs.push(it.mark ? { a: it.a, mark: true } : { a: it.a, text: it.text })
      if (it.glue) segs.push({ a: it.a, mark: true })
    }
    const pIdx = pages.length + (page.slots + 1 > lines && page.lines.length ? 1 : 0)
    for (const it of cur) {
      if (it.mark) continue
      if (!ayahStart[it.a]) ayahStart[it.a] = { page: pIdx, line: -1 }
      const m = (spread[it.a] ??= {})
      m[pIdx] = (m[pIdx] ?? 0) + 1
    }
    push({ kind: 'text', segs, justify: !last && width >= lineW * JUSTIFY_MIN, fill: Math.round((width / lineW) * 1000) / 1000 })
    const lineIdx = page.lines.length - 1
    for (const it of cur) if (!it.mark && ayahStart[it.a].page === pIdx && ayahStart[it.a].line === -1) ayahStart[it.a].line = lineIdx
    cur = []
    width = 0
  }
  items.forEach((it, k) => {
    const add = cur.length ? spaceW + it.w : it.w
    if (cur.length && width + add > maxW) flush(false)
    width += cur.length ? spaceW + it.w : it.w
    cur.push(it)
    if (k === items.length - 1) flush(true)
  })
  if (page.lines.length) pages.push(page)
  const ayahSplit = {}
  for (const [a, m] of Object.entries(spread)) {
    const parts = Object.entries(m).map(([p, words]) => ({ page: Number(p), words })).sort((x, y) => x.page - y.page)
    if (parts.length > 1) ayahSplit[a] = parts
  }
  for (const p of pages) {
    const as = p.lines.flatMap((l) => l.segs.filter((s) => s.a > 0).map((s) => s.a))
    p.firstAyah = as.length ? Math.min(...as) : 0
    p.lastAyah = as.length ? Math.max(...as) : 0
    delete p.slots
  }
  if (basm) ayahStart[0] = { page: 0, line: 1 }
  return { pages, ayahStart, ayahSplit }
}

// Memoised on (surah, fontPx, lineW, lines): Al-Baqarah is one pass, kept while the geometry holds.
const layoutCache = new Map()
export function layoutCached(key, args) {
  if (layoutCache.has(key)) return layoutCache.get(key)
  const out = layoutSurah(args)
  layoutCache.set(key, out)
  if (layoutCache.size > 6) layoutCache.delete(layoutCache.keys().next().value)
  return out
}

// Views: a spread v shows right = page 2v, left = page 2v+1 (null = blank paper past the end).
export const viewOfPage = (p, mode) => (mode === 'spread' ? p >> 1 : p)
export const viewCount = (pageCount, mode) => (mode === 'spread' ? Math.ceil(pageCount / 2) : pageCount)
export function pagesOfView(v, mode, pageCount) {
  if (mode !== 'spread') return { single: v }
  return { right: 2 * v, left: 2 * v + 1 < pageCount ? 2 * v + 1 : null }
}
// Resize anchor: the view that holds this ayah in the new layout.
export function anchorView(layout, ayah, mode) {
  const st = layout?.ayahStart?.[ayah] ?? layout?.ayahStart?.[1]
  return st ? viewOfPage(st.page, mode) : 0
}
export function viewAyah(layout, v, mode) {
  const { pages } = layout
  const p = mode === 'spread' ? 2 * v : v
  return pages[p]?.firstAyah || pages[p + 1]?.firstAyah || 1
}
