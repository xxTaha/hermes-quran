// v0.5c: 3D mushaf — opening, page turn, reduced motion, storage (T17–T20, T25, T26)
// plus the two v0.5b carry-overs: a medallion never starts a line; the view takes a new player.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadPlugin, makeCtx, nodes, SRC } from './harness.mjs'

const P = await loadPlugin()
const OPTS = { mode: 'spread', views: 10, reduced: false }

test('carry-over 1: an ayah medallion never starts a line (last word + medallion glued), all 114 surahs, 4 geometries', () => {
  const geos = [{ measure: (s) => 10 * s.length, spaceW: 10, markW: 30, lineW: 400, lines: 9 }]
  for (const w of [360, 700, 1100]) { // bookFit pages with a proportional fake font (0.5 em per character)
    const f = P.bookFit(w, Infinity, 900)
    geos.push({ measure: (s) => s.length * f.fontPx * 0.5, spaceW: f.fontPx * 0.25, markW: f.fontPx * 1.6, lineW: f.lineW, lines: f.lines })
  }
  let lines = 0
  for (const g of geos) {
    for (let s = 1; s <= 114; s++) {
      const L = P.layoutSurah({ ayahs: P.getSurahAyahs(s), surah: s, ...g })
      let marks = 0
      for (const pg of L.pages) for (const l of pg.lines) {
        if (l.kind !== 'text') continue
        lines += 1
        assert.ok(!l.segs[0].mark, `surah ${s}: a line starts with medallion ${l.segs[0].a}`)
        l.segs.forEach((sg, i) => { if (sg.mark) { marks += 1; assert.ok(i > 0 && !l.segs[i - 1].mark && l.segs[i - 1].a === sg.a, 'medallion follows its own last word') } })
      }
      assert.equal(marks, P.getSurahAyahs(s).length, `surah ${s}: one medallion per ayah`)
    }
  }
  assert.ok(lines > 10000, `checked ${lines} lines`)
})

test('carry-over 1: real Baqarah tokens — every medallion sits after the last token of its ayah', () => {
  const ayahs = P.getSurahAyahs(2)
  const L = P.layoutSurah({ ayahs, surah: 2, measure: (s) => 10 * s.length, spaceW: 10, markW: 30, lineW: 400, lines: 9 })
  const flat = L.pages.flatMap((p) => p.lines.flatMap((l) => l.segs))
  for (let i = 0; i < flat.length; i++) {
    if (!flat[i].mark) continue
    const a = flat[i].a
    const toks = P.tokenizeAyah(a === 1 ? P.splitBasmalah(2, ayahs[0]).rest : ayahs[a - 1])
    assert.ok(flat[i - 1].text.endsWith(toks[toks.length - 1]), `ayah ${a}: medallion glued to «${toks[toks.length - 1]}»`)
  }
})

test('carry-over 2: the timings effect depends on the player (a new player under the same view loads its timings)', async () => {
  const mv = SRC.slice(SRC.indexOf('export function MushafView'), SRC.indexOf('// v0.4: «ع | EN» segmented'))
  assert.match(mv, /useEffect\(\(\) => \{ if \(open\) void player\.loadTimings\(\) \}, \[open, n, reciterId, player\]\)/)
  const pv = SRC.length && (await import('node:fs')).readFileSync(new URL('../preview/preview.src.js', import.meta.url), 'utf8')
  assert.match(pv, /jsx\(Q\.QuranPage, \{ player \}, `m\$\{mounts\}`\)/, 'preview remounts the React tree per player')
  assert.match(pv, /'follow-2'/, 'preview state: surah 2, timings, playing at 10:11')
})

test('T17 planTurn matches the §5 table (4 cases); a request at the first or last view is a no-op', () => {
  const v = 3
  assert.deepEqual(P.planTurn('spread', v, 'next'), { side: 'L', dir: 'next', front: 7, back: 8, under: { R: 6, L: 9 }, after: { R: 8, L: 9 }, to: 4 })
  assert.deepEqual(P.planTurn('spread', v, 'prev'), { side: 'R', dir: 'prev', front: 6, back: 5, under: { R: 4, L: 7 }, after: { R: 4, L: 5 }, to: 2 })
  assert.deepEqual(P.planTurn('single', v, 'next'), { side: 'S', dir: 'next', front: 3, back: null, under: { S: 4 }, after: { S: 4 }, to: 4 })
  assert.deepEqual(P.planTurn('single', v, 'prev'), { side: 'S', dir: 'prev', front: 2, back: null, under: { S: 3 }, after: { S: 2 }, to: 2 })
  const first = { view: 0, follow: true, fade: false, turn: null }
  const last = { view: 9, follow: true, fade: false, turn: null }
  assert.equal(P.requestTurn(first, 'prev', OPTS), first)
  assert.equal(P.requestTurn(last, 'next', OPTS), last)
  // RTL rule in CSS, fixed for both UI languages: next = left leaf, origin at its right edge, 0 → +180°.
  assert.match(SRC, /\.q-bk-leaf\[data-side=L\]\{left:0;transform-origin:100% 50%;animation:q-bk-fwd /)
  assert.match(SRC, /@keyframes q-bk-fwd\{from\{transform:translateZ\(3px\) rotateY\(0deg\)\}to\{transform:translateZ\(3px\) rotateY\(180deg\)\}\}/)
  assert.match(SRC, /@keyframes q-bk-back\{from\{transform:translateZ\(3px\) rotateY\(0deg\)\}to\{transform:translateZ\(3px\) rotateY\(-180deg\)\}\}/)
  const s = P.requestTurn(first, 'next', OPTS)
  assert.deepEqual([s.view, s.turn.plan.side, s.turn.fast, s.turn.ms, P.shownView(s)], [0, 'L', false, 700, 1])
})

test('T18 keyToAction and swipeToAction give identical results for AR and EN UI', () => {
  const keys = ['ArrowLeft', 'PageDown', 'ArrowRight', 'PageUp', 'Home', 'End', ' ', 'x']
  assert.deepEqual(keys.map((k) => P.keyToAction(k, 'ar')), keys.map((k) => P.keyToAction(k, 'en')))
  assert.deepEqual(keys.map((k) => P.keyToAction(k, 'ar')), ['next', 'next', 'prev', 'prev', 'first', 'last', null, null])
  const swipes = [[80, 10, 300], [-80, 10, 300], [40, 0, 100], [80, 60, 300], [80, 0, 700], [-49, 0, 50]]
  assert.deepEqual(swipes.map(([x, y, t]) => P.swipeToAction(x, y, t, 'ar')), swipes.map(([x, y, t]) => P.swipeToAction(x, y, t, 'en')))
  assert.deepEqual(swipes.map(([x, y, t]) => P.swipeToAction(x, y, t, 'en')), ['next', 'prev', null, null, null, 'prev'])
})

test('T19 a request during a turn commits the first turn, then starts the second with fast: true (450 ms)', () => {
  let s = P.requestTurn({ view: 2, follow: false, fade: false, turn: null }, 'next', OPTS)
  assert.equal(s.view, 2)
  s = P.requestTurn(s, 'next', OPTS)
  assert.deepEqual([s.view, s.turn.dir, s.turn.fast, s.turn.ms, s.turn.plan.front], [3, 'next', true, 450, 7])
  s = P.commitTurn(s)
  assert.deepEqual([s.view, s.turn], [4, null])
  // single mode keeps its own (shorter) durations
  const one = P.requestTurn(P.requestTurn({ view: 0, turn: null }, 'next', { ...OPTS, mode: 'single' }), 'next', { ...OPTS, mode: 'single' })
  assert.deepEqual([one.view, one.turn.fast, one.turn.ms], [1, true, 300])
  // a request that would leave the book commits the running turn and stops there
  const end = P.requestTurn(P.requestTurn({ view: 8, turn: null }, 'next', OPTS), 'next', OPTS)
  assert.deepEqual([end.view, end.turn], [9, null])
})

test('T20 a jump of more than one view is a crossfade, not a turn; an adjacent view turns (auto-turn uses the same path)', () => {
  const s = { view: 2, follow: true, fade: false, turn: null }
  const far = P.goTo(s, 7, OPTS)
  assert.deepEqual([far.view, far.turn, far.fade], [7, null, true])
  const near = P.goTo(s, 3, OPTS)
  assert.deepEqual([near.view, near.turn.dir, near.fade], [2, 'next', false])
  assert.equal(P.goTo(s, 1, OPTS).turn.dir, 'prev')
  assert.equal(P.goTo(s, 2, OPTS), s)
  assert.equal(P.goTo(near, 3, OPTS), near, 'the running turn already lands there')
  const mid = P.goTo(near, 9, OPTS)
  assert.deepEqual([mid.view, mid.turn], [9, null])
  assert.match(SRC, /setBk\(\(s\) => \(s\.follow \? goTo\(s, target, opts\) : s\)\)/, 'auto-turn calls goTo')
})

test('T25 reduced motion skips turns, normal turns use the duration for each layout', () => {
  for (const [mode, normal, fast] of [['spread', 700, 450], ['single', 420, 300]]) {
    assert.equal(P.turnMs(mode, false), normal)
    assert.equal(P.turnMs(mode, true), fast)
  }
  const r = { ...OPTS, reduced: true }
  let s = { view: 3, follow: true, fade: false, turn: null }
  for (const d of ['next', 'next', 'prev']) { s = P.requestTurn(s, d, r); assert.equal(s.turn, null); assert.equal(s.fade, true) }
  assert.equal(s.view, 4)
  assert.equal(P.goTo(s, 5, r).turn, null)
  assert.match(SRC, /@media \(prefers-reduced-motion:reduce\)\{\.q-bk-book,\.q-bk-book \.q-bk-cover,\.q-bk-leaf,\.q-bk-shade,\.q-bk-cast\{transition:none!important;animation:none!important\}/)
  assert.match(SRC, /\.q-bk\[data-reduced=true\] \.q-bk-book\[data-fade=true\] \.q-bk-ink\{animation-duration:160ms\}/)
  // performance: will-change only on the leaf (mounted only during a turn) and the cover while opening/closing
  const css = SRC.slice(SRC.indexOf('const CSS = `'), SRC.indexOf('export function injectStyle'))
  const wc = css.split('}').filter((r) => r.includes('will-change')).map((r) => `${r}}`)
  assert.ok(wc.length >= 2)
  assert.ok(wc.every((rule) => /\.q-bk-leaf\{|data-bk=opening\] \.q-bk-cover,\.q-bk-book\[data-bk=closing\] \.q-bk-cover/.test(rule) || !/q-bk/.test(rule)), wc.join('\n'))
  // never flatten preserve-3d: no opacity/filter/overflow on stage or book
  for (const rule of SRC.match(/\.q-bk-(stage|book)\{[^}]*\}/g)) assert.ok(!/opacity|filter|overflow|contain/.test(rule), rule)
})

test('T26 book storage round-trips, tolerates garbage; the opening plays only on the first mount of a session', () => {
  const ctx = makeCtx({})
  const player = P.createPlayer(ctx)
  assert.deepEqual(player.readBook(), { v: 1, open: false })
  player.writeBook(true)
  assert.deepEqual(player.readBook(), { v: 1, open: true })
  for (const junk of [null, 'open', 7, [], { v: 1, open: 'yes' }]) assert.deepEqual(P.readBook(junk), { v: 1, open: false })
  const session = { played: false }
  assert.deepEqual(P.openingPhase({ v: 1, open: false }, session), { phase: 'closed', play: false })
  assert.deepEqual(P.openingPhase({ v: 1, open: true }, session), { phase: 'closed', play: true }, 'first mount: play')
  session.played = true
  assert.deepEqual(P.openingPhase({ v: 1, open: true }, session), { phase: 'open', play: false }, 'later mount: instant')
  assert.deepEqual(P.openingPhase({ v: 1, open: true }, { played: false }, true), { phase: 'open', play: false }, 'reduced: instant')
  assert.equal(P.OPEN_SAFETY_MS, 1500)
  assert.ok(P.CLOSE_SAFETY_MS >= 900)
  player.dispose()
})

test('render: closed book = cover button with the ornament; at most 4 page DOMs during a turn; leaf copies are aria-hidden', () => {
  const layout = P.layoutSurah({ ayahs: P.getSurahAyahs(2), surah: 2, measure: (s) => 10 * s.length, spaceW: 10, markW: 30, lineW: 400, lines: 9 })
  const t = P.T('ar')
  const page = P.BookPage({ layout, p: 3, cur: -1, timed: true, t, onSeek: () => {}, name: 'البقرة', count: 286, copy: true })
  assert.ok(nodes(page).filter((n) => n.props?.className === 'q-bk-mark').every((m) => m.props.tabIndex === -1))
  assert.equal(P.BookPage({ layout, p: 999, t, cur: -1, timed: false, onSeek: () => {}, name: '', count: 0 }).props['data-page'], 'blank')
  // the MushafView render: 2 static pages at rest + 2 leaf faces (front/back) during a spread turn = 4
  const mv = SRC.slice(SRC.indexOf('export function MushafView'), SRC.indexOf('// v0.4: «ع | EN» segmented'))
  assert.equal((mv.match(/page\(under\.[LRS]\)/g) ?? []).length, 3, 'L, R (spread) or S (single)')
  assert.equal((mv.match(/page\(turn\.plan\.(front|back), true\)/g) ?? []).length, 2)
  assert.match(mv, /className: 'q-bk-leaf', 'data-side': turn\.plan\.side, 'data-dir': turn\.dir, 'aria-hidden': 'true'/)
  assert.match(mv, /'aria-live': 'polite'/)
  // cover art: indigo board, gold strokes, the title; no <image>, no external href
  const art = SRC.slice(SRC.indexOf('function CoverArt'), SRC.indexOf('function Cartouche'))
  assert.match(art, /t\.bkCover/)
  assert.ok(!/'image'|href|https?:/.test(art))
  assert.equal(P.AR.bkCover, 'القرآن الكريم')
  assert.equal(P.EN.bkCover, 'القرآن الكريم')
})
