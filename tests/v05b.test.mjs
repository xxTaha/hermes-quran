// v0.5b: mushaf tab — layout engine, views, static spread, audio sync (Offscreen tests T10–T16, T21–T24).
// Real Tanzil text from the bundle (getSurahAyahs) with a fake measurer (width = 10 × length). Big strings use assert.ok.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FakeAudio, loadPlugin, makeCtx, nodes, text, tick } from './harness.mjs'

const P = await loadPlugin()
const fake = (s) => 10 * s.length
const GEO = { measure: fake, spaceW: 10, markW: 30, lineW: 400, lines: 9 }
const lay = (surah, geo = GEO) => P.layoutSurah({ ayahs: P.getSurahAyahs(surah), surah, ...geo })
const slots = (page) => page.lines.reduce((n, l) => n + (l.slots ?? 1), 0)
const lineW = (l) => l.segs.reduce((w, s, i) => w + (i ? GEO.spaceW : 0) + (s.mark ? GEO.markW : P.tokenizeAyah(s.text).reduce((x, t, k) => x + (k ? GEO.spaceW : 0) + fake(t), 0)), 0)

test('T10 fake measurer: no line exceeds 0.97 × lineW; no page has more than `lines` slots (all 114 surahs)', () => {
  for (let s = 1; s <= 114; s++) {
    const L = lay(s)
    for (const pg of L.pages) {
      assert.ok(slots(pg) <= GEO.lines, `surah ${s}: ${slots(pg)} slots`)
      assert.ok(pg.lines.length <= GEO.lines)
      for (const l of pg.lines) if (l.kind === 'text') assert.ok(lineW(l) <= GEO.lineW * 0.97 + 1e-9, `surah ${s} line too wide`)
    }
  }
})

test('T11 segments in order reproduce every ayah exactly once; firstAyah/lastAyah monotonic; justify rules', () => {
  for (const s of [1, 2, 9, 18, 112, 114]) {
    const src = P.getSurahAyahs(s)
    const L = lay(s)
    const parts = new Map()
    let marks = 0
    let basm = null
    let lastA = 0
    for (const pg of L.pages) for (const l of pg.lines) for (const sg of l.segs) {
      if (sg.a === 0) { basm = sg.text; continue }
      assert.ok(sg.a >= lastA, 'ayah order')
      lastA = sg.a
      if (sg.mark) { marks += 1; continue }
      parts.set(sg.a, [...(parts.get(sg.a) ?? []), sg.text])
    }
    assert.equal(marks, src.length, `surah ${s}: one medallion per ayah`)
    src.forEach((a, i) => {
      const got = parts.get(i + 1).join(' ')
      assert.ok((i === 0 && basm ? `${basm} ${got}` : got) === a, `surah ${s} ayah ${i + 1}`)
    })
    for (let i = 1; i < L.pages.length; i++) {
      assert.ok(L.pages[i].firstAyah >= L.pages[i - 1].firstAyah && L.pages[i].lastAyah >= L.pages[i - 1].lastAyah)
      assert.ok(L.pages[i].firstAyah <= L.pages[i].lastAyah)
    }
    const all = L.pages.flatMap((p) => p.lines).filter((l) => l.kind === 'text')
    assert.equal(all[all.length - 1].justify, false, 'last line of the surah is start-aligned')
    for (const l of all) if (l.fill < 0.7) assert.equal(l.justify, false, 'a line under 70 % is start-aligned')
  }
})

test('T12 head + basmalah slots: 2+1 normal, 2+0 for surah 9, 2+0 for surah 1 (1:1 is text); basmalah from data', () => {
  const head = (s) => { const ls = lay(s).pages[0].lines; return [ls[0].kind, ls[0].slots, ls[1].kind] }
  assert.deepEqual(head(2), ['head', 2, 'basm'])
  assert.deepEqual(head(112), ['head', 2, 'basm'])
  assert.deepEqual(head(9), ['head', 2, 'text'])
  assert.deepEqual(head(1), ['head', 2, 'text'])
  assert.equal(lay(1).pages[0].lines[1].segs[0].a, 1)
  const b = lay(112).pages[0].lines[1].segs[0].text
  assert.ok(P.getSurahAyahs(112)[0].startsWith(`${b} `), 'basmalah sliced from ayah 1')
  assert.equal(lay(112).ayahStart[0].page, 0)
})

test('T13 ayahStart + ayahSplit on a crafted surah where one ayah spans two pages', () => {
  // 3 slots/page: page 0 = head(2) + 1 line. Ayah 1 = 8 words of 9 chars (100 px each with space) on 250 px lines.
  const w = 'ابتثجحخدذ'
  const ayahs = [Array(8).fill(w).join(' '), 'قصير']
  const L = P.layoutSurah({ ayahs, surah: 9, measure: fake, spaceW: 10, markW: 30, lineW: 250, lines: 3 })
  assert.deepEqual(L.ayahStart[1], { page: 0, line: 1 })
  assert.deepEqual(L.ayahSplit[1], [{ page: 0, words: 2 }, { page: 1, words: 6 }])
  assert.equal(L.ayahSplit[2], undefined)
  assert.equal(L.ayahStart[2].page, L.pages.length - 1)
  // On real text, every ayahStart points at the line holding the ayah's first segment.
  const R = lay(2)
  for (let a = 1; a <= 286; a++) {
    const { page, line } = R.ayahStart[a]
    assert.ok(R.pages[page].lines[line].segs.some((sg) => sg.a === a && !sg.mark), `2:${a}`)
  }
  for (const [a, parts] of Object.entries(R.ayahSplit)) {
    assert.equal(parts.reduce((n, p) => n + p.words, 0), P.tokenizeAyah(a === '1' ? P.splitBasmalah(2, P.getSurahAyahs(2)[0]).rest : P.getSurahAyahs(2)[a - 1]).length)
  }
})

test('T14 bookFit at 360/639/640/1100/1700: mode, W in [260, 520], lines >= 8', () => {
  const want = { 360: 'single', 639: 'single', 640: 'spread', 1100: 'spread', 1700: 'spread' }
  for (const [w, mode] of Object.entries(want)) {
    for (const [ph, vh] of [[900, 1000], [Infinity, 700], [300, 400]]) {
      const f = P.bookFit(Number(w), ph, vh)
      assert.equal(f.mode, mode)
      assert.ok(f.W >= 260 && f.W <= 520, `W ${f.W}`)
      assert.ok(f.lines >= 8, `lines ${f.lines} at ${w}/${ph}/${vh}`)
      assert.equal(f.H, Math.round(f.W * 1.45))
      assert.equal(f.lineW, f.W - 2 * f.padX)
      assert.ok(f.lines * f.lineH + 2 * f.padY + 24 <= f.H)
    }
  }
  assert.deepEqual([P.bookFit(360, 900, 1000).W, P.bookFit(360, 900, 1000).lines], [328, 11]) // spec example
})

test('T15 viewOfPage, view count, odd page count -> blank last left page', () => {
  assert.equal(P.viewOfPage(5, 'spread'), 2)
  assert.equal(P.viewOfPage(5, 'single'), 5)
  assert.equal(P.viewCount(7, 'spread'), 4)
  assert.equal(P.viewCount(7, 'single'), 7)
  assert.deepEqual(P.pagesOfView(0, 'spread', 7), { right: 0, left: 1 })
  assert.deepEqual(P.pagesOfView(3, 'spread', 7), { right: 6, left: null })
  assert.deepEqual(P.pagesOfView(3, 'single', 7), { single: 3 })
  // Rendered: the blank left page has the frame but no ink and no page number.
  const t = P.T('ar')
  const L = lay(112)
  const tree = P.BookPage({ layout: L, p: -1, blank: true, cur: -1, timed: false, t, onSeek() {}, name: 'x', count: 4 })
  const ns = nodes(tree)
  assert.ok(ns.some((n) => n.props?.className === 'q-bk-frame'))
  assert.ok(!ns.some((n) => n.props?.className === 'q-bk-ink'))
})

test('T16 resize anchor: after re-layout the view still contains the anchor ayah', () => {
  const a = lay(2, { ...GEO, lineW: 300, lines: 12 })
  const b = lay(2, { ...GEO, lineW: 520, lines: 9 })
  for (const mode of ['spread', 'single']) {
    for (const v of [0, 3, 7, P.viewCount(a.pages.length, mode) - 1]) {
      const anchor = P.viewAyah(a, v, mode)
      const nv = P.anchorView(b, anchor, mode)
      const ps = mode === 'spread' ? [2 * nv, 2 * nv + 1] : [nv]
      assert.ok(ps.some((p) => b.pages[p] && b.pages[p].firstAyah <= anchor && b.pages[p].lastAyah >= anchor), `${mode} v${v} anchor ${anchor}`)
    }
  }
})

test('T21 ayahAt: before first, exact boundaries, gap, after last, empty, ayah 0 and -1 entries', () => {
  const rows = P.parseTimings({ data: { ayahs: [[2, 9000, 15000], [0, 0, 3000], [-1, -1, -1], [1, 4000, 8000], [3, 15000, 20000]] } })
  assert.deepEqual(rows.map((r) => r[0]), [-1, 0, 1, 2, 3], 'sorted by start')
  assert.equal(P.ayahAt([[1, 4000, 8000]], 100), -1, 'before the first ayah')
  assert.equal(P.ayahAt(rows, 0), 0, 'ayah 0 = basmalah')
  assert.equal(P.ayahAt(rows, 3500), 0, 'gap keeps the previous')
  assert.equal(P.ayahAt(rows, 4000), 1, 'exact start')
  assert.equal(P.ayahAt(rows, 8500), 1, 'gap after 1')
  assert.equal(P.ayahAt(rows, 15000), 3, 'boundary 2|3 -> the new ayah')
  assert.equal(P.ayahAt(rows, 99999), 3, 'after the last')
  assert.equal(P.ayahAt([], 5), -1)
  assert.equal(P.ayahAt(null, 5), -1)
  assert.equal(P.ayahAt([[-1, 0, 900]], 10), -1, "isti'adhah is not an ayah")
  assert.equal(P.parseTimings({ data: { ayahs: [] } }), null)
  assert.equal(P.parseTimings(null), null)
  const big = Array.from({ length: 286 }, (_, i) => [i + 1, i * 1000, i * 1000 + 900])
  for (const ms of [0, 999, 1000, 141_950, 285_500]) assert.equal(P.ayahAt(big, ms), Math.floor(ms / 1000) + 1)
})

test('T22 split ayah: page switch time = start + (end − start) × wordsOnEarlierPages / totalWords', () => {
  const parts = [{ page: 3, words: 2 }, { page: 4, words: 6 }]
  assert.deepEqual(P.splitTimes(parts, 10000, 18000), [10000, 12000])
  const layout = { ayahStart: [null, { page: 3, line: 8 }], ayahSplit: { 1: parts } }
  const rows = [[1, 10000, 18000]]
  assert.equal(P.targetPage(layout, rows, 11999), 3)
  assert.equal(P.targetPage(layout, rows, 12000), 4)
  assert.equal(P.targetPage(layout, rows, 17000), 4)
  assert.deepEqual(P.splitTimes([{ page: 0, words: 1 }, { page: 1, words: 1 }, { page: 2, words: 2 }], 0, 4000), [0, 1000, 2000])
  assert.equal(P.targetPage(layout, [[0, 0, 900]], 10), 0, 'basmalah -> page 0')
  assert.equal(P.targetPage(layout, [], 10), null)
})

test('T23 follow logic: manual browse sets follow=false; pill/new surah/medallion set true; no auto-turn while false', () => {
  let s = { view: 0, follow: true }
  s = P.bookStep(s, { type: 'target', view: 1, timed: true })
  assert.deepEqual([s.view, s.follow, s.kind], [1, true, 'turn'], 'adjacent auto-turn')
  s = P.bookStep(s, { type: 'target', view: 5, timed: true })
  assert.equal(s.kind, 'jump', 'farther = crossfade jump')
  s = P.bookStep(s, { type: 'manual', to: 2 })
  assert.deepEqual([s.view, s.follow], [2, false])
  const still = P.bookStep(s, { type: 'target', view: 6, timed: true })
  assert.equal(still, s, 'no auto-turn while browsing')
  assert.deepEqual(P.bookStep(s, { type: 'pill', view: 6 }), { view: 6, follow: true, fade: true })
  assert.equal(P.bookStep(s, { type: 'surah' }).follow, true)
  assert.equal(P.bookStep(s, { type: 'surah' }).view, 0)
  assert.equal(P.bookStep(s, { type: 'medallion' }).follow, true)
  // Keys are the same for both UI languages: ArrowLeft/PageDown = next.
  assert.deepEqual(['ArrowLeft', 'PageDown', 'ArrowRight', 'PageUp', 'Home', 'End', 'x'].map(P.bookKey), ['next', 'next', 'prev', 'prev', 'first', 'last', null])
})

test('T24 no timings: no highlight, no auto-turn, medallions aria-disabled and inert; the tracking note shows', async () => {
  assert.equal(P.bookStep({ view: 0, follow: true }, { type: 'target', view: 1, timed: false }).view, 0)
  assert.equal(P.ayahAt(null, 5000), -1)
  const t = P.T('en')
  let seeks = 0
  const page = P.BookPage({ layout: lay(112), p: 0, cur: P.ayahAt(null, 5000), timed: false, t, onSeek: () => { seeks += 1 }, name: 'الإخلاص', count: 4 })
  const marks = nodes(page).filter((n) => n.props?.className === 'q-bk-mark')
  assert.equal(marks.length, 4)
  for (const m of marks) { assert.equal(m.props['aria-disabled'], 'true'); m.props.onClick() }
  assert.equal(seeks, 0)
  assert.ok(!nodes(page).some((n) => n.props?.['data-cur']), 'no highlight')
  // Player: 404 timings -> state none; the open book shows bk.noTimings.
  const Pl = await loadPlugin()
  const ctx = makeCtx({ 'local.book': { v: 1, open: true }, 'local.lang': 'en', 'local.surah': 112 })
  FakeAudio.all = []
  Pl.resetFeelingUi()
  Pl.default.register(ctx)
  const player = nodes(ctx.regs.find((r) => r.area === 'routes').render()).find((n) => n.__props?.player)?.__props.player
  await player.loadTimings()
  assert.equal(player.s.timings.get().state, 'none')
  await Pl.verifyText()
  Pl.feelingUi.tab.set('mushaf')
  const out = text(ctx.regs.find((r) => r.area === 'routes').render())
  assert.match(out, /Ayah tracking is not available for this reciter/)
  assert.match(out, /Quran text: Tanzil Project/)
})

test('T24b with timings: highlight + medallion seeks the recitation (playFrom) and follows', async () => {
  const Pl = await loadPlugin({
    fetchImpl: async (url) => {
      if (/ayah-timings\?ayah=1-4$/.test(url)) return { ok: true, json: async () => ({ data: { ayahs: [[0, 0, 4000], [1, 4000, 8000], [2, 8000, 11000], [3, 11000, 14000], [4, 14000, 18000]] } }) }
      const m = /surahs\/(\d+)$/.exec(url)
      if (m) return { ok: true, json: async () => ({ data: { files: { original: { url: `https://f.example/${m[1]}.mp3` } } } }) }
      return { ok: false, status: 404, json: async () => ({}) }
    }
  })
  const ctx = makeCtx({ 'local.book': { v: 1, open: true }, 'local.surah': 112 })
  Pl.resetFeelingUi()
  Pl.default.register(ctx)
  const player = nodes(ctx.regs.find((r) => r.area === 'routes').render()).find((n) => n.__props?.player)?.__props.player
  await player.loadTimings()
  assert.equal(player.s.timings.get().state, 'ok')
  assert.equal(player.s.timings.get().rows.length, 5)
  player.playFrom(8000) // idle -> start at 8 s
  await tick()
  const a = player.audio()
  a.meta(18)
  assert.equal(a.currentTime, 8)
  assert.equal(player.s.elapsed.get(), 8)
  a.fire('playing')
  player.s.elapsed.set(9)
  await Pl.verifyText()
  Pl.feelingUi.tab.set('mushaf')
  const ns = nodes(ctx.regs.find((r) => r.area === 'routes').render())
  const cur = ns.filter((n) => n.props?.['data-cur'] === 'true')
  assert.ok(cur.length >= 2 && cur.every((n) => n.props['data-a'] === 2 || n.props.className === 'q-bk-mark'), 'ayah 2 highlighted')
  assert.equal(cur.filter((n) => n.props['aria-current'] === 'true').length, 1)
  // Playing: a medallion seeks inside the loaded file.
  player.playFrom(14000)
  assert.equal(a.currentTime, 14)
})

test('tabs: three tabs, mushaf label AR/EN, arrows follow UI direction; book storage key round-trips and tolerates junk', () => {
  assert.deepEqual(P.TAB_IDS, ['surahs', 'feelings', 'mushaf'])
  assert.equal(P.AR.tabMushaf, 'المصحف')
  assert.equal(P.EN.tabMushaf, 'Mushaf')
  assert.equal(P.tabKey('ArrowLeft', 'surahs', 'ar'), 'feelings')
  assert.equal(P.tabKey('ArrowLeft', 'surahs', 'en'), 'mushaf')
  assert.equal(P.tabKey('ArrowRight', 'mushaf', 'en'), 'surahs')
  assert.equal(P.K.book, 'local.book')
  for (const junk of [null, 1, 'x', { open: true }, { v: 2, open: true }]) assert.deepEqual(P.readBook(junk), { v: 1, open: false })
  assert.deepEqual(P.readBook({ v: 1, open: true }), { v: 1, open: true })
  assert.equal(P.fill(P.AR.bkPages, { a: 1, b: 2, m: 30 }), 'الصفحتان 1 و2 من 30')
  for (const k of Object.keys(P.AR)) assert.ok(k in P.EN, k)
})

test('Quran text rules: no letter-spacing on Arabic text; book lines nowrap; no ellipsis on book text; text only via getSurahAyahs', async () => {
  const { SRC } = await import('./harness.mjs')
  const css = SRC.slice(SRC.indexOf('const CSS = `'), SRC.indexOf('export function injectStyle'))
  // The Orbit title has English-only tracking. No other selector may set it.
  for (const match of css.matchAll(/([^{}]+)\{[^{}]*letter-spacing\s*:/g)) {
    assert.equal(match[1].trim(), '[lang=en] .o-info .q-title')
  }
  assert.ok(/\.q-bk-line\{[^}]*white-space:nowrap/.test(css), 'book lines nowrap')
  assert.ok(/\.q-bk-line\[data-justify=true\]\{text-align:justify;text-align-last:justify\}/.test(css), 'justify rule')
  for (const rule of css.match(/\.q-bk[^{]*\{[^}]*\}/g)) assert.ok(!/text-overflow|line-clamp/.test(rule), rule)
  const ui = SRC.slice(SRC.indexOf('function CoverArt'), SRC.indexOf('// v0.4: «ع | EN» segmented'))
  assert.match(ui, /getSurahAyahs\(n\)/)
  assert.ok(!/[\u064B-\u0652]/.test(ui), 'no hand-typed (vowelled) Quran text in the mushaf UI')
})
