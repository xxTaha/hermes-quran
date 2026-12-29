import { AR, fill } from '../data/locales.js'
import { fmtTime } from '../core/playback.js'
import { useAtom } from '../core/state.js'
import { h } from './shared.js'
import { PlayButton } from './Transport.js'

// ---- v0.5b «المصحف». Static book: open/close and page changes are instant
// (a 240 ms crossfade on the ink); the 3D open and turn come in v0.5c. Text only from getSurahAyahs, only after
// verifyText() said 'text'; otherwise marker mode. No letter-spacing on Arabic; lines nowrap + justify.
const COVER_GOLD = 'var(--q-bk-cover-gold)'
function CoverArt({ t }) {
  const g = { fill: 'none', stroke: COVER_GOLD, strokeWidth: 1.5 }
  const corner = (x, y, sx, sy) => h('path', { key: `c${x}${y}`, ...g, d: `M${x} ${y + sy * 34}a34 34 0 0 0 ${sx * 34} ${-sy * 34}M${x} ${y + sy * 22}a22 22 0 0 0 ${sx * 22} ${-sy * 22}` })
  return h('svg', { className: 'q-bk-ornament', viewBox: '0 0 300 435', 'aria-hidden': 'true', focusable: 'false', preserveAspectRatio: 'none' },
    h('defs', null, h('pattern', { id: 'q-bk-dia', width: 16, height: 12, patternUnits: 'userSpaceOnUse' },
      h('path', { ...g, strokeWidth: 1, d: 'M0 6L8 0L16 6L8 12Z M8 0V12' }))),
    h('rect', { x: 0, y: 0, width: 300, height: 435, rx: 8, fill: 'var(--q-bk-cover)' }),
    h('rect', { x: 12, y: 12, width: 276, height: 411, rx: 4, ...g }),
    h('rect', { x: 18, y: 18, width: 264, height: 399, rx: 3, ...g, strokeWidth: 1 }),
    corner(18, 18, 1, 1), corner(282, 18, -1, 1), corner(18, 417, 1, -1), corner(282, 417, -1, -1),
    h('rect', { x: 50, y: 92, width: 200, height: 12, fill: 'url(#q-bk-dia)' }),
    h('rect', { x: 50, y: 331, width: 200, height: 12, fill: 'url(#q-bk-dia)' }),
    h('circle', { cx: 150, cy: 217, r: 84, ...g }),
    h('rect', { x: 90, y: 157, width: 120, height: 120, ...g }),
    h('rect', { x: 90, y: 157, width: 120, height: 120, ...g, transform: 'rotate(45 150 217)' }),
    h('circle', { cx: 150, cy: 217, r: 92, ...g, strokeWidth: 1 }),
    // v0.5c rosette: 16 gold petals on the outer ring, lozenges at the border midpoints (strokes only).
    Array.from({ length: 16 }, (_, i) => h('path', { key: `p${i}`, ...g, strokeWidth: 1, transform: `rotate(${i * 22.5} 150 217)`, d: 'M150 125Q157 118 150 110Q143 118 150 125Z' })),
    [[150, 18], [150, 417], [18, 217.5], [282, 217.5]].map(([x, y]) => h('path', { key: `z${x}${y}`, ...g, fill: 'var(--q-bk-cover)', d: `M${x} ${y - 9}L${x + 9} ${y}L${x} ${y + 9}L${x - 9} ${y}Z` })),
    h('rect', { x: 66, y: 195, width: 168, height: 44, rx: 22, fill: 'var(--q-bk-cover)', stroke: COVER_GOLD, strokeWidth: 1.5 }), // title plaque
    h('text', { x: 150, y: 217, className: 'q-bk-cover-title', textAnchor: 'middle', dominantBaseline: 'central', lang: 'ar', direction: 'rtl' }, t.bkCover))
}

function Cartouche({ name, count }) {
  return h('div', { className: 'q-bk-head', lang: 'ar', dir: 'rtl' },
    h('svg', { className: 'q-bk-head-art', viewBox: '0 0 300 60', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
      h('path', { d: 'M14 30L34 6H266L286 30L266 54H34Z', fill: 'none', stroke: 'var(--q-bk-gold)', strokeWidth: 1.5, vectorEffect: 'non-scaling-stroke' }),
      h('path', { d: 'M22 30L38 11H262L278 30L262 49H38Z', fill: 'none', stroke: 'var(--q-bk-gold)', strokeWidth: 1, vectorEffect: 'non-scaling-stroke' }),
      h('path', { d: 'M2 30h10M288 30h10', stroke: 'var(--q-bk-gold)', strokeWidth: 1.5, vectorEffect: 'non-scaling-stroke' })),
    h('span', { className: 'q-bk-head-name' }, `${AR.surahPrefix} ${name}`),
    h('span', { className: 'q-bk-head-meta' }, fill(AR.bkAyahsCount, { n: count })))
}

// One medallion: the Western-digit number, a <button> that seeks there (aria-disabled without timings).
function Medallion({ a, cur, timed, t, onSeek, first, copy = false }) {
  const on = a === cur
  return h('button', {
    type: 'button', className: 'q-bk-mark', 'data-cur': on ? 'true' : undefined, 'aria-current': on && first ? 'true' : undefined,
    tabIndex: copy ? -1 : undefined,
    'aria-label': fill(t.bkPlayFrom, { n: a }), title: fill(t.bkPlayFrom, { n: a }), 'aria-disabled': timed ? undefined : 'true',
    onClick: () => { if (timed) onSeek(a) }
  }, h('span', { className: 'q-bk-mark-n' }, String(a)))
}

// copy = a leaf face during a turn (aria-hidden by the leaf; its medallions leave the tab order).
export function BookPage({ layout, p, cur, timed, t, onSeek, name, count, blank = false, copy = false }) {
  const page = blank || !layout || p === null || p < 0 ? null : layout.pages[p] ?? null
  const seen = new Set()
  const lineEl = (ln, i) => {
    if (ln.kind === 'head') return h(Cartouche, { key: `l${i}`, name, count })
    const kids = []
    ln.segs.forEach((sg, k) => {
      if (k) kids.push(' ')
      const first = !seen.has(sg.a)
      seen.add(sg.a)
      if (sg.mark) kids.push(h(Medallion, { key: `m${k}`, a: sg.a, cur, timed, t, onSeek, first: false, copy }))
      else kids.push(h('span', { key: `s${k}`, className: 'q-bk-seg', 'data-a': sg.a, 'data-cur': sg.a === cur ? 'true' : undefined, 'aria-current': sg.a === cur && first ? 'true' : undefined }, sg.text))
    })
    return h('div', { key: `l${i}`, className: `q-bk-line q-bk-${ln.kind}`, 'data-justify': ln.justify ? 'true' : 'false' }, kids)
  }
  return h('div', { className: 'q-bk-page', lang: 'ar', dir: 'rtl', 'data-page': page ? String(p + 1) : 'blank' },
    h('div', { className: 'q-bk-frame', 'aria-hidden': 'true' }),
    page ? h('div', { className: 'q-bk-ink' }, page.lines.map(lineEl)) : null,
    page ? h('div', { className: 'q-bk-pno q-num', 'aria-hidden': 'true' }, String(p + 1)) : null)
}

// Narrow layout only (CSS): play/pause, surah name, time. Existing handlers, no new state.
function BookMiniBar({ player, name }) {
  const elapsed = useAtom(player.s.elapsed)
  return h('div', { className: 'q-bk-mini' }, h(PlayButton, { player, compact: true }),
    h('span', { className: 'q-bk-mini-name q-ellipsis' }, name), h('span', { className: 'q-time q-num', dir: 'ltr' }, fmtTime(elapsed)))
}

export { CoverArt, Cartouche, Medallion, BookMiniBar }
