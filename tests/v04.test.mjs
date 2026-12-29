// v0.4: EN/AR switch, explicit catalogue locale, waveform seeking, no-wrap pills, «انتهى المقطع», v0.3 bugs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SRC, FakeAudio, loadPlugin, makeCtx, tick, okFetch, nodes, text } from './harness.mjs'

const P = await loadPlugin()

function page(env) { return env.ctx.regs.find((r) => r.area === 'routes').render() }
async function registered({ storage = {}, fetchImpl, sdk } = {}) {
  const seen = []
  const Pl = await loadPlugin({ fetchImpl: fetchImpl ?? okFetch(seen), sdk })
  const ctx = makeCtx(storage)
  FakeAudio.all = []
  Pl.resetFeelingUi()
  Pl.default.register(ctx)
  return { P: Pl, ctx, seen }
}
// The player behind the registered page: every component gets it as a prop.
const playerOf = (tree) => tree.__props?.player ?? nodes(tree).find((n) => n.__props?.player)?.__props.player

// Live shapes (9 Dec 2026): /v4/surahs?locale=en and ?locale=ar. The bare route follows Accept-Language.
const FALLBACK = P.parseFallback()
const EN_NAMES = P.fallbackEn()
const enBody = () => ({ data: FALLBACK.map((s, i) => ({ number: s.n, name: i === 19 ? 'Ta\u00ADHa' : EN_NAMES[i], ayah_count: s.ayahs, revelation: s.makki ? 'makki' : 'madani' })) })
const arBody = () => ({ data: FALLBACK.map((s) => ({ number: s.n, name: s.name, ayah_count: s.ayahs, revelation: s.makki ? 'makki' : 'madani' })) })
function catalogueFetch(seen, { arAnswersEnglish = false } = {}) {
  const base = okFetch(seen)
  return async (url, init) => {
    if (/\/v4\/surahs(\?|$)/.test(url)) {
      seen.push({ url, init })
      const en = /locale=en/.test(url) || arAnswersEnglish || !/locale=/.test(url)
      return { ok: true, json: async () => (en ? enBody() : arBody()) }
    }
    return base(url, init)
  }
}

// ---- 1. language switch ----------------------------------------------------------------------
test('lang: AR and EN string tables have identical key sets, all non-empty; feelings/basis EN complete', () => {
  assert.deepEqual(Object.keys(P.EN).sort(), Object.keys(P.AR).sort())
  for (const [k, v] of Object.entries(P.EN)) assert.ok(typeof v === 'string' && v.length > 0, `EN.${k}`)
  for (const [k, v] of Object.entries(P.AR)) assert.ok(typeof v === 'string' && v.length > 0, `AR.${k}`)
  assert.deepEqual(Object.keys(P.FEELINGS_EN).sort(), P.FEELINGS.map((f) => f.id).sort())
  for (const f of Object.values(P.FEELINGS_EN)) assert.ok(f.name && f.sub && !/[\u0600-\u06FF]/.test(f.name + f.sub))
  assert.deepEqual(Object.keys(P.BASIS_LABEL_EN).sort(), Object.keys(P.BASIS_LABEL).sort())
  for (const r of P.RECITERS) assert.ok(r.enShort && r.enFull && /^[A-Za-z][A-Za-z' -]+$/.test(r.enFull), r.id)
  assert.equal(P.EN.chip, 'Quran'); assert.equal(P.EN.nav, 'Quran'); assert.equal(P.AR.chip, 'Quran'); assert.equal(P.AR.nav, 'Quran')
})

test('lang: default ar (rtl); toggle -> en persists in ctx.storage and flips dir/lang; restart restores; junk -> ar', async () => {
  const env = await registered()
  let root = page(env)
  assert.equal(root.props.dir, 'rtl'); assert.equal(root.props.lang, 'ar')
  const seg = nodes(root).find((n) => n.props?.className === 'q-seg')
  assert.equal(seg.props.role, 'group')
  const btns = nodes(seg).filter((n) => n.type === 'button')
  assert.deepEqual(btns.map((b) => text(b)), ['ع', 'EN'], '«ع | EN»')
  assert.deepEqual(btns.map((b) => b.props['aria-pressed']), ['true', 'false'])
  btns[1].props.onClick()
  assert.equal(env.ctx.store.get('local.lang'), 'en')
  root = page(env)
  assert.equal(root.props.dir, 'ltr'); assert.equal(root.props.lang, 'en')
  assert.equal(root.props['aria-label'], 'Quran player')
  assert.match(text(root), /Ready to play/)
  assert.doesNotMatch(text(root), /جاهز للتشغيل/)
  // Labels in the bars stay "Quran".
  assert.equal(env.ctx.regs.find((r) => r.area === 'sidebar.nav').data.label, 'Quran')
  assert.match(text(env.ctx.regs.find((r) => r.area === 'statusBar.right').render()), /^Quran/)
  nodes(root).find((n) => n.props?.className === 'q-seg').props.children[0].props.onClick()
  assert.equal(env.ctx.store.get('local.lang'), 'ar')
  assert.equal(page(env).props.dir, 'rtl')
  const restored = await registered({ storage: { 'local.lang': 'en' } })
  assert.equal(page(restored).props.dir, 'ltr')
  const junk = await registered({ storage: { 'local.lang': 'fr' } })
  assert.equal(page(junk).props.lang, 'ar')
})

test('lang: switching never touches playback (no audio, no recitation request)', async () => {
  const env = await registered()
  playerOf(page(env)).setLang('en')
  await tick()
  assert.equal(FakeAudio.all.length, 0)
  assert.equal(env.seen.filter((x) => x.url.includes('/recitations/')).length, 0)
})

test('lang EN: surah title in English with the Arabic name beside it; reciter from name_latin; rows bilingual', async () => {
  const env = await registered({ storage: { 'local.lang': 'en', 'local.surah': 103 } })
  const root = page(env)
  const title = nodes(root).find((n) => n.props?.id === 'q-surah-title')
  assert.equal(text(title), "Al-'Asr")
  const meta = nodes(root).find(n => n.props?.className === 'o-meta')
  const ar = nodes(meta).find(n => n.props?.lang === 'ar')
  assert.match(text(meta), /No\. 103/)
  assert.equal(text(ar), 'العصر')
  assert.equal(ar.props.dir, 'rtl')
  assert.match(text(nodes(root).find((n) => /q-reciter/.test(n.props?.className ?? ''))), /Al-Hussary/)
  const rows = nodes(root).filter((n) => n.props?.role === 'option')
  assert.equal(rows[0].props['aria-label'], 'Surah Al-Fatihah, number 1, Meccan, 7 ayahs')
  assert.match(text(rows[0]), /Al-Fatihah/)
  assert.match(text(rows[0]), /الفاتحة/)
})

test('lang EN: feeling cards get English titles and sub-lines; the ayah text in the detail stays Arabic (Tanzil)', async () => {
  const env = await registered({ storage: { 'local.lang': 'en' } })
  env.P.feelingUi.tab.set('feelings')
  const grid = page(env)
  const cards = nodes(grid).filter((n) => n.props?.className === 'q-ticket')
  assert.equal(cards.length, 10)
  assert.match(text(cards[0]), /Distress/)
  assert.match(text(cards[0]), /When your chest feels tight/)
  assert.equal(cards[0].props['aria-label'], 'Distress, card 1 of 10')
  assert.match(text(grid), /How do you feel right now\?/)
  cards.find((c) => c.props['data-feeling'] === '07').props.onClick()
  const detail = page(env)
  assert.match(text(detail), /Patience/)
  const ayah = nodes(detail).find((n) => n.props?.className === 'q-feel-ayah-text')
  assert.equal(ayah.props.lang, 'ar')
  assert.equal(text(ayah), `«${env.P.FEELINGS.find((f) => f.id === '07').line2.text}»`)
  const tags = nodes(detail).filter((n) => /\bq-basis\b/.test(n.props?.className ?? '')).map((n) => text(n))
  assert.ok(tags.includes('Ayah'))
  assert.match(text(detail), /Ayahs 153–157/)
  assert.match(text(detail), /← Feelings/)
})

// ---- 2. catalogue locale (bug 1) --------------------------------------------------------
test('surah names: explicit ?locale per language on /v4/surahs only; EN fetched once, soft hyphens fixed, cached per language', async () => {
  const seen = []
  const env = await registered({ fetchImpl: catalogueFetch(seen) })
  const player = playerOf(page(env))
  await player.loadSurahs()
  assert.deepEqual(seen.map((x) => x.url), ['https://api.mp3quran.net/v4/surahs?locale=ar'], 'AR mode never asks for EN')
  player.setLang('en'); await tick(); await tick()
  player.setLang('ar'); player.setLang('en'); await tick()
  assert.deepEqual(seen.map((x) => x.url), ['https://api.mp3quran.net/v4/surahs?locale=ar', 'https://api.mp3quran.net/v4/surahs?locale=en'])
  assert.equal(player.s.surahsEn.get()[19], 'Ta-Ha')
  assert.equal(env.ctx.store.get('local.surahsEn')[19], 'Ta-Ha')
  assert.equal(env.ctx.store.get('local.surahs')[0].name, 'الفاتحة')
  // Playing after that: the recitation route still has no locale (400 on the live API).
  player.start(1); await tick()
  const rec = seen.map((x) => x.url).concat(env.seen.map((x) => x.url)).filter((u) => u.includes('/recitations/'))
  for (const u of rec) assert.ok(!/locale/.test(u), u)
  // Starting in EN: one EN request after the AR one, both explicit.
  const seen2 = []
  const env2 = await registered({ storage: { 'local.lang': 'en' }, fetchImpl: catalogueFetch(seen2) })
  await playerOf(page(env2)).loadSurahs()
  assert.deepEqual(seen2.map((x) => x.url), ['https://api.mp3quran.net/v4/surahs?locale=ar', 'https://api.mp3quran.net/v4/surahs?locale=en'])
  for (const { url } of seen.concat(seen2).filter((x) => /\/v4\/surahs/.test(x.url))) assert.ok(/[?&]locale=(ar|en)$/.test(url), url)
})

test('bug 1: the Arabic title never contains Latin letters (API answers in English, stale v0.3 cache, offline)', async () => {
  const latin = /[A-Za-z]/
  // a) the server answers English to the ar request (what the bare route did with Accept-Language: en)
  const seen = []
  const env = await registered({ storage: { 'local.surah': 103 }, fetchImpl: catalogueFetch(seen, { arAnswersEnglish: true }) })
  await playerOf(page(env)).loadSurahs()
  const titleOf = (e) => text(nodes(page(e)).find((n) => n.props?.id === 'q-surah-title'))
  assert.equal(titleOf(env), 'سورة العصر')
  assert.ok(!latin.test(titleOf(env)))
  assert.equal(env.ctx.store.get('local.surahs'), undefined, 'an English answer is not cached as the Arabic list')
  // b) a v0.3 cache that holds English names is ignored
  const stale = enBody().data
  const env2 = await registered({ storage: { 'local.surah': 103, 'local.surahs': stale }, fetchImpl: async () => { throw new Error('offline') } })
  assert.ok(!latin.test(titleOf(env2)))
  // c) every AR row name in the list is Arabic, and so is the bundled fallback
  for (const s of FALLBACK) assert.ok(!latin.test(s.name), s.name)
  for (const n of nodes(page(env2)).filter((x) => x.props?.className === 'q-row-primary')) assert.ok(!latin.test(text(n)), text(n))
  assert.equal(P.parseSurahs({ data: stale }), null)
})

test('search: English names match in EN (case/punctuation free); Arabic still works', () => {
  const names = (q) => P.searchSurahs(FALLBACK, q, EN_NAMES).map((s) => s.n)
  assert.deepEqual(names('baqarah'), [2])
  assert.deepEqual(names('Al Baqarah'), [2])
  assert.deepEqual(names('surah yasin'), [36])
  assert.deepEqual(names('ta-ha'), [20])
  assert.deepEqual(names('البقرة'), [2])
  assert.deepEqual(names('2').slice(0, 1), [2])
  assert.deepEqual(P.parseSurahsEn(enBody())[19], 'Ta-Ha')
  assert.equal(P.parseSurahsEn({ data: enBody().data.slice(1) }), null)
  assert.equal(P.parseSurahsEn(arBody()), null, 'Arabic names are not an EN list')
})

test('Orbit: fractional seeking clamps to the audio duration and updates the visible slider', async () => {
  const env = await registered()
  const player = playerOf(page(env))
  player.start(112)
  await tick()
  const audio = player.audio()
  audio.meta(14.05)
  audio.fire('playing')
  const wave = () => nodes(page(env)).find(n => n.props?.className === 'o-wave')
  const slider = () => nodes(wave()).find(n => n.type === 'input').props
  for (const [value, expected] of [[-1, 0], [7.03, 7.03], [22, 14.05], [0, 0]]) {
    slider().onChange({ target: { value: String(value) } })
    assert.equal(audio.currentTime, expected)
    assert.equal(slider().value, expected)
  }
  player.dispose()
})

test('Orbit: accessible seek range, clock and distinct surah dial stay synchronized', async () => {
  const env = await registered({ storage: { 'local.surah': 1 } })
  const player = playerOf(page(env))
  const tree = () => nodes(page(env))
  const byClass = cls => tree().find(n => n.props?.className === cls)
  const seek = () => nodes(byClass('o-wave')).find(n => n.type === 'input').props
  assert.equal(seek().disabled, true)
  player.start(1); await tick()
  const a = FakeAudio.all[0]; a.fire('playing'); a.meta(200); a.currentTime = 100; a.fire('timeupdate')
  assert.equal(byClass('o-meter').props.dir, 'ltr')
  const range = seek()
  assert.equal(range.type, 'range')
  assert.equal(range.disabled, false)
  assert.equal(range['aria-label'], 'موضع التلاوة')
  assert.equal(range.max, 200); assert.equal(range.value, 100)
  assert.equal(range['aria-valuetext'], '1:40 من 3:20')
  assert.deepEqual(tree().filter(n => n.props?.className === 'o-time').map(text), ['1:40','3:20'])
  assert.equal(byClass('o-flare').type, 'canvas')
  const dial = byClass('o-control').props
  assert.equal(dial.role, 'slider')
  assert.deepEqual([dial['aria-valuemin'],dial['aria-valuemax'],dial['aria-valuenow']], [1,114,1])
  range.onKeyDown({ key: 'ArrowRight', shiftKey: false, preventDefault() {} })
  assert.equal(player.s.elapsed.get(), 105)
  range.onChange({ target: { value: '20' } })
  assert.equal(player.s.elapsed.get(), 20)
  assert.equal(seek().value, 20)
  assert.equal(a.currentTime, 20)
  const classes = tree().map(n => n.props?.className ?? '').join(' ')
  for (const c of ['q-deck-repeat', 'q-deck-sleep', 'q-transport', 'q-play', 's-hifz', 's-sakina']) assert.match(classes, new RegExp(c))
  assert.doesNotMatch(SRC, /q-heart|q-like|cover-art|q-cover/i)
  assert.match(SRC, /\.q-play\{[^}]*--q-glow-ring/)
  const allowed = new Set(['pearl-level','o-sound','o-pulse','o-appear','s-in','s-drift','s-approach','s-rays','s-show'])
  for (const [,name] of SRC.matchAll(/@keyframes\s+([\w-]+)/g)) {
    assert.ok(name.startsWith('q-bk-') || allowed.has(name), name)
  }
  assert.match(SRC, /prefers-reduced-motion:\s*reduce/)
})

// ---- 4. pills never wrap (bug 2) --------------------------------------------------------
const PILLISH = /\bq-(reciter|tab|seg-btn|timepill|back|basis)\b/
test('every pill carries q-pill (nowrap, min-width:max-content) in AR and EN, on both tabs and in a feeling detail', async () => {
  assert.match(SRC, /\n\.q-pill\{white-space:nowrap;min-width:max-content;flex:none\}/)
  let checked = 0
  for (const lang of ['ar', 'en']) {
    const env = await registered({ storage: { 'local.lang': lang } })
    const trees = [page(env)]
    env.P.feelingUi.tab.set('feelings'); trees.push(page(env))
    env.P.feelingUi.feeling.set('04'); trees.push(page(env))
    for (const tree of trees) {
      for (const n of nodes(tree).filter((x) => PILLISH.test(x.props?.className ?? ''))) {
        assert.match(n.props.className, /\bq-pill\b/, `${lang}: ${n.props.className}`)
        checked += 1
      }
    }
  }
  assert.ok(checked >= 30, `checked ${checked} pills`)
})

test('bug 2: repeat and sleep are icon-only deck buttons; the full label lives in the Tip and the accessible name', async () => {
  for (const lang of ['ar', 'en']) {
    const env = await registered({ storage: { 'local.lang': lang, 'local.repeat': 'next' } })
    playerOf(page(env)).setSleep(15)
    const root = page(env)
    const rep = nodes(root).find((n) => /q-deck-repeat/.test(n.props?.className ?? ''))
    const slp = nodes(root).find((n) => /q-deck-sleep/.test(n.props?.className ?? ''))
    const t = lang === 'en' ? P.EN : P.AR
    assert.equal(rep.props.title, `${t.repeat}: ${t.repeatNext}`)
    assert.equal(rep.props['aria-label'], rep.props.title)
    assert.equal(text(rep), '', 'no visible text that could wrap')
    assert.equal(slp.props.title, `${t.sleep}: 15:00`)
    assert.equal(text(slp), '')
    assert.ok(!nodes(root).some((n) => /q-chipbtn/.test(n.props?.className ?? '')), 'old text pills are gone')
  }
  assert.doesNotMatch(SRC, /\.q-chipbtn/)
})

// ---- 5. «انتهى المقطع» (regression) --------------------------------------------------------
test('state rangeEnded: a ranged pick that ends says «انتهى المقطع» / "Passage ended"; whole surah keeps «انتهت السورة»', async () => {
  const ranged = { surah: 2, whole: false, ayahFrom: 153, ayahTo: 157, fallback: false, startMs: 1, endMs: 2 }
  assert.equal(P.statusText('ended', null, P.AR, ranged), 'انتهى المقطع')
  assert.equal(P.statusText('ended', null, P.EN, ranged), 'Passage ended')
  assert.equal(P.statusText('ended', null, P.AR, { surah: 2, whole: true }), 'انتهت السورة')
  assert.equal(P.statusText('ended', null, P.AR, { ...ranged, fallback: true }), 'انتهت السورة', 'fallback played the whole surah')
  assert.equal(P.statusText('ended', null, P.AR, null), 'انتهت السورة')
  assert.equal(P.statusText('ended', null), 'انتهت السورة')
  assert.equal(P.statusText('ended', 'sleepFired', P.AR, ranged), 'أوقف مؤقّت النوم التشغيل')
  assert.equal(P.statusText('playing', null, P.AR, ranged), 'جارٍ التشغيل')
  // Rendered: the page status line follows the range atom.
  const env = await registered()
  const player = playerOf(page(env))
  player.s.range.set(ranged); player.s.status.set('ended')
  assert.match(text(nodes(page(env)).find((n) => /\bq-status\b/.test(n.props?.className ?? ''))), /انتهى المقطع/)
})

// ---- 6. other v0.3 screenshot bugs ---------------------------------------------------------------
test('bug 3: the card foot shows «التالي» (up next) when continuing, not inside a feeling range; wide card stretches', async () => {
  const env = await registered({ storage: { 'local.surah': 102, 'local.repeat': 'next' } })
  const up = nodes(page(env)).find((n) => n.props?.className === 'q-upnext')
  assert.match(text(up), /التالي/)
  assert.match(text(up), /سورة العصر/)
  const player = playerOf(page(env))
  player.setRepeat('off')
  assert.equal(nodes(page(env)).find((n) => n.props?.className === 'q-upnext'), undefined)
  assert.match(SRC, /@container \(min-width:860px\)\{[^\n]*\.q-cols\{flex-direction:row;align-items:stretch/)
  assert.match(SRC, /\.orbit01 \.o-player\{[^}]*display:flex/)
})

// Text wrapping: «…عَنِ النَّا» — Quran text was cut by an ellipsis. Quran text may wrap, never truncate.
const cssRule = (sel) => [...SRC.matchAll(new RegExp(`\\n${sel.replace(/[.[\]=]/g, '\\$&')}\\{([^}]*)\\}`, 'g'))].map((m) => m[1]).join(';')
test('item 6: card ayah text is never truncated (no ellipsis, nowrap or line clamp on any class it carries)', async () => {
  const env = await registered()
  env.P.feelingUi.tab.set('feelings')
  const subs = nodes(page(env)).filter((n) => /\bq-ayah\b/.test(n.props?.className ?? ''))
  assert.equal(subs.length, 10)
  for (const n of subs) {
    assert.equal(n.props.lang, 'ar')
    const f = env.P.FEELINGS.find((x) => x.line2.text === text(n))
    assert.ok(f, `full Tanzil snippet shown: ${text(n)}`)
    for (const cls of n.props.className.split(/\s+/)) {
      const body = cssRule(`.${cls}`)
      assert.doesNotMatch(body, /text-overflow|white-space:nowrap|line-clamp|overflow:hidden/, `.${cls}{${body}}`)
    }
  }
  const card08 = text(subs.find((n) => P.normalizeAr(text(n)).startsWith('والكاظمين')))
  assert.equal(P.normalizeAr(card08.split(' ').at(-1)), 'ناس', 'card 08 ends with the whole word «الناس»')
  assert.doesNotMatch(SRC, /\.q-ticket-text[^{]*\{[^}]*overflow:hidden/)
})

test('item 7: page title has a real line box (line-height ≥ 1.6, no clipping overflow) and header top padding', () => {
  const h1 = cssRule('.q-h1')
  assert.match(h1, /line-height:1\.7/)
  assert.doesNotMatch(h1, /overflow:hidden|white-space:nowrap/)
  assert.match(cssRule('.q-head'), /padding-top:8px/)
})

test('item 11: list rows never shrink (real accessible boxes): list children are flex:none, rows min-height 52px', () => {
  assert.match(SRC, /\n\.q-list>\*\{flex:none\}/)
  assert.match(cssRule('.q-row'), /min-height:52px/)
  assert.doesNotMatch(SRC, /content-visibility/)
})

test('bug 4/5: tabs keep a full line box (no clipped Arabic); rows read number, name, meta in DOM order (dir does the rest)', async () => {
  assert.match(SRC, /\n\.q-tab\{[^}]*height:100%[^}]*line-height:1\.4/)
  assert.doesNotMatch(SRC, /\n\.q-tab\{[^}]*line-height:1;/)
  assert.doesNotMatch(SRC, /\.o-player\{[^}]*position:sticky;top:0/, 'no sticky card covering the tabs on narrow widths')
  const env = await registered()
  const row = nodes(page(env)).find((n) => n.props?.role === 'option')
  assert.deepEqual(row.props.children.map((c) => c.props.className), ['q-num-badge q-num', 'q-row-name', 'q-row-meta q-faint', 'o-row-play'])
  assert.equal(row.props.children.at(-1).props['aria-hidden'], true)
  assert.equal(row.props['data-surah'], 1)
  assert.equal(page(env).props.dir, 'rtl')
})
