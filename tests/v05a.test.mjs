// v0.5a: theme switch (T1–T4) and the verified Tanzil text bundle (T5–T9).
// Big strings are compared with assert.ok(a === b): a failing assert.equal would print 1.2 MB of Quran text.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { SRC, FakeAudio, loadPlugin, makeCtx, nodes } from './harness.mjs'
import { parseTanzil, block, embed, BEGIN, END, TANZIL, sha256Hex } from '../scripts/embed-tanzil.mjs'

const P = await loadPlugin()
const RAW = readFileSync(TANZIL, 'utf8')
const REF = parseTanzil(RAW)

async function registered(storage = {}) {
  const Pl = await loadPlugin()
  const ctx = makeCtx(storage)
  FakeAudio.all = []
  Pl.resetFeelingUi()
  Pl.default.register(ctx)
  const tree = ctx.regs.find((r) => r.area === 'routes').render()
  const player = tree.__props?.player ?? nodes(tree).find((n) => n.__props?.player)?.__props.player
  return { P: Pl, ctx, player, page: () => ctx.regs.find((r) => r.area === 'routes').render() }
}

// ---- Theme -----------------------------------------------------------------------------------
test('T1 resolveTheme: all 6 pref × detected combinations (+ junk)', () => {
  const want = { 'auto/light': 'light', 'auto/dark': 'dark', 'light/light': 'light', 'light/dark': 'light', 'dark/light': 'dark', 'dark/dark': 'dark' }
  for (const [k, v] of Object.entries(want)) {
    const [pref, detected] = k.split('/')
    assert.equal(P.resolveTheme(pref, detected), v, k)
  }
  assert.equal(P.resolveTheme('sepia', 'dark'), 'dark', 'unknown pref acts as auto')
  assert.equal(P.resolveTheme('auto', undefined), 'light')
})

test('T2 storage: key local.theme (same style as local.lang); junk/missing -> auto; write then read round-trips', async () => {
  assert.equal(P.K.theme, 'local.theme')
  assert.match(P.K.lang, /^local\./)
  for (const junk of [undefined, null, '', 'sepia', 1, { a: 1 }]) assert.equal(P.validThemePref(junk), 'auto')
  const a = await registered({ 'local.theme': 'sepia' })
  assert.equal(a.player.s.themePref.get(), 'auto')
  a.player.setThemePref('dark')
  assert.equal(a.ctx.store.get('local.theme'), 'dark')
  const b = await registered(Object.fromEntries(a.ctx.store))
  assert.equal(b.player.s.themePref.get(), 'dark')
  assert.equal(b.player.s.theme.get(), 'dark')
  b.player.setThemePref('nonsense')
  assert.equal(b.ctx.store.get('local.theme'), 'auto')
})

test('T3 manual pref wins over detection; back to auto adopts detected; root + popovers carry theme and colorScheme', async () => {
  const { player, page } = await registered()
  player.s.detected.set('light')
  player.setThemePref('light')
  player.s.detected.set('dark')
  assert.equal(player.s.theme.get(), 'light')
  let root = nodes(page()).find((n) => n.props?.className?.split(' ').includes('q-root'))
  assert.equal(root.props['data-q-theme'], 'light')
  assert.equal(root.props['data-q-theme-pref'], 'light')
  assert.equal(root.props.style.colorScheme, 'light')
  player.setThemePref('auto')
  assert.equal(player.s.theme.get(), 'dark')
  root = nodes(page()).find((n) => n.props?.className?.split(' ').includes('q-root'))
  assert.equal(root.props['data-q-theme'], 'dark')
  assert.equal(root.props.style.colorScheme, 'dark')
  // An already-open portalled popover is updated in place when the effective theme changes.
  const el = { dataset: { qTheme: 'dark' }, style: {} }
  globalThis.document.querySelectorAll = (sel) => (sel === '.q-pop' ? [el] : [])
  player.setThemePref('light')
  assert.equal(el.dataset.qTheme, 'light')
  assert.equal(el.style.colorScheme, 'light')
  delete globalThis.document.querySelectorAll
})

test('T3b no per-popover DOM detection: Pop reads only the player theme atom; watcher feeds `detected`', () => {
  const pop = SRC.slice(SRC.indexOf('function Pop('), SRC.indexOf('function IconButton('))
  assert.doesNotMatch(pop, /getComputedStyle|themeFromColor|matchMedia|MutationObserver/)
  assert.match(pop, /useAtom\(player\.s\.theme\)/)
  assert.match(pop, /colorScheme: theme/)
  assert.match(SRC, /createThemeWatcher\(ctx, player\.s\.detected\)/)
})

test('T4 radiogroup: ArrowLeft = next in AR, previous in EN; Home/End; exactly one aria-checked; strings §9', async () => {
  assert.equal(P.themeKey('ArrowLeft', 'auto', 'ar'), 'light')
  assert.equal(P.themeKey('ArrowRight', 'auto', 'ar'), 'dark')
  assert.equal(P.themeKey('ArrowLeft', 'auto', 'en'), 'dark')
  assert.equal(P.themeKey('ArrowRight', 'auto', 'en'), 'light')
  assert.equal(P.themeKey('ArrowLeft', 'dark', 'ar'), 'auto', 'wraps')
  assert.equal(P.themeKey('Home', 'dark', 'en'), 'auto')
  assert.equal(P.themeKey('End', 'auto', 'ar'), 'dark')
  assert.equal(P.themeKey('a', 'auto', 'ar'), null)
  const { player, page } = await registered()
  for (const lang of ['ar', 'en']) {
    player.setLang(lang)
    for (const pref of P.THEME_PREFS) {
      player.setThemePref(pref)
      const all = nodes(page())
      const group = all.find((n) => n.props?.role === 'radiogroup')
      assert.equal(group.props['aria-label'], lang === 'ar' ? 'المظهر' : 'Appearance')
      const radios = all.filter((n) => n.props?.role === 'radio')
      assert.equal(radios.length, 3)
      assert.deepEqual(radios.filter((r) => r.props['aria-checked'] === 'true').map((r) => r.props['data-theme-id']), [pref])
      assert.deepEqual(radios.map((r) => r.props.tabIndex), P.THEME_PREFS.map((id) => (id === pref ? 0 : -1)))
      for (const r of radios) assert.ok(r.props['aria-label'] && r.props.title === r.props['aria-label'])
    }
    // Before «ع | EN» in the header.
    const head = nodes(page()).find((n) => n.type === 'header')
    const order = nodes(head).filter((n) => n.props?.role === 'radiogroup' || (n.props?.role === 'group' && n.props?.className === 'q-seg'))
    assert.deepEqual(order.map((n) => n.props.role), ['radiogroup', 'group'])
  }
  // Keyboard on the group moves the selection.
  player.setLang('ar'); player.setThemePref('auto')
  const group = nodes(page()).find((n) => n.props?.role === 'radiogroup')
  group.props.onKeyDown({ key: 'ArrowLeft', preventDefault() {}, currentTarget: {} })
  assert.equal(player.s.themePref.get(), 'light')
  assert.deepEqual([P.AR.themeAuto, P.AR.themeLight, P.AR.themeDark], ['تلقائي (يتبع Hermes)', 'فاتح', 'داكن'])
  assert.deepEqual([P.EN.themeAuto, P.EN.themeLight, P.EN.themeDark], ['Auto (follows Hermes)', 'Light', 'Dark'])
})

// ---- Text integrity --------------------------------------------------------------------------
test('T5 QT: 114 chunks, 6236 lines; QT.join("\\n") is byte-equal to the Tanzil reference ayah texts', () => {
  assert.equal(P.QT.length, 114)
  P.QT.forEach((c, s) => assert.equal(c.split('\n').length, REF.counts[s], `chunk ${s + 1}`))
  assert.ok(Buffer.from(P.QT.join('\n'), 'utf8').equals(Buffer.from(REF.ayahs.join('\n'), 'utf8')), 'QT.join differs from the reference')
  assert.ok(P.quranText() === REF.ayahs.join('\n'))
  const lines = P.quranText().split('\n')
  assert.equal(lines.length, 6236)
  assert.deepEqual(P.QT_COUNTS, REF.counts)
  assert.deepEqual(P.QT_COUNTS, P.parseFallback().map((s) => s.ayahs), 'counts agree with the surah catalogue')
  const rebuilt = []
  let i = 0
  P.QT_COUNTS.forEach((c, s) => { for (let a = 1; a <= c; a += 1) rebuilt.push(`${s + 1}|${a}|${lines[i++]}`) })
  const refAyahLines = RAW.split('\n').filter((l) => /^\d+\|\d+\|/.test(l)).join('\n')
  assert.ok(rebuilt.join('\n') === refAyahLines, 'rebuilt text differs from data/tanzil/quran-simple.txt')
  for (let n = 1; n <= 114; n += 1) assert.equal(P.getSurahAyahs(n).length, REF.counts[n - 1])
  assert.ok(P.getSurahAyahs(114).at(-1) === REF.ayahs.at(-1))
  assert.deepEqual(P.getSurahAyahs(0), [])
  assert.deepEqual(P.getSurahAyahs(115), [])
  assert.deepEqual(P.getSurahAyahs('x'), [])
  // Licence comment verbatim inside the block.
  const licence = RAW.slice(RAW.indexOf('# PLEASE DO NOT REMOVE')).replace(/\n+$/, '')
  assert.ok(SRC.includes(`/*\n${licence}\n*/`), 'Tanzil copyright block is not verbatim in plugin.js')
})

test('T6 runtime gate: QT_SHA256 = sha256(QT.join); verifyText -> text; one corrupted char -> markers', async () => {
  const full = P.quranText()
  assert.equal(P.QT_SHA256, createHash('sha256').update(full, 'utf8').digest('hex'))
  assert.equal(await P.verifyText(), P.TEXT_MODE)
  const bad = full.slice(0, 100) + (full[100] === 'ا' ? 'ب' : 'ا') + full.slice(101)
  assert.equal(await P.verifyText({ text: bad }), P.MARKER_MODE)
  assert.equal(await P.verifyText({ sha: '0'.repeat(64) }), P.MARKER_MODE)
  assert.equal(await P.verifyText({ subtle: null }), P.MARKER_MODE, 'no crypto.subtle -> markers')
  assert.equal(await P.verifyText({ subtle: { digest: () => Promise.reject(new Error('x')) } }), P.MARKER_MODE)
  assert.equal(P.MARKER_MODE, 'markers')
})

test('T7 basmalah split: 112 surahs basm + " " + rest = ayah 1, rest non-empty; surahs 1 and 9 have none', () => {
  let n = 0
  const basms = new Set()
  for (let s = 1; s <= 114; s += 1) {
    const a1 = P.getSurahAyahs(s)[0]
    const { basm, rest } = P.splitBasmalah(s, a1)
    if (s === 1 || s === 9) { assert.equal(basm, null, `surah ${s}`); assert.ok(rest === a1); continue }
    assert.ok(basm && rest.length > 0, `surah ${s}`)
    assert.ok(`${basm} ${rest}` === a1, `surah ${s} round-trip`)
    basms.add(basm); n += 1
  }
  assert.equal(n, 112)
  // Data check: the prefix is 1:1's 4 words, except where Tanzil writes it with one extra mark (DESIGN §4 warned
  // about this). This is why the line is sliced from the data and never compared to a constant.
  assert.ok(basms.has(P.getSurahAyahs(1)[0]))
  for (const b of basms) assert.equal(b.split(' ').length, 4)
  assert.ok(basms.size <= 2, `basmalah variants: ${basms.size}`)
})

test('T8 tokens: every ayah round-trips through tokenizeAyah; no token is mark-only', () => {
  const MARK_ONLY = /^[\u06D6-\u06ED]+$/
  let glued = 0
  for (let s = 1; s <= 114; s += 1) {
    for (const a of P.getSurahAyahs(s)) {
      const toks = P.tokenizeAyah(a)
      assert.ok(toks.join(' ') === a, `round-trip ${s}`)
      for (const t of toks) assert.ok(!MARK_ONLY.test(t), `mark-only token in surah ${s}`)
      glued += toks.filter((t) => t.includes(' ')).length
    }
  }
  assert.ok(glued > 0, 'the Simple text has pause marks, so some tokens are glued')
  // Crafted: mark after a word glues back; U+06DE glues forward; a mark-only first word glues forward.
  assert.deepEqual(P.tokenizeAyah('a \u06D6 b'), ['a \u06D6', 'b'])
  assert.deepEqual(P.tokenizeAyah('a \u06DE b'), ['a', '\u06DE b'])
  assert.deepEqual(P.tokenizeAyah('\u06DE'), ['\u06DE'])
  assert.deepEqual(P.tokenizeAyah('a \u06E9'), ['a \u06E9'])
})

test('T9 embed script: idempotent, block is current, sits at the very end between QT markers', () => {
  const once = embed(SRC)
  assert.ok(once === SRC, 'plugin.js Tanzil block is stale: run node scripts/embed-tanzil.mjs')
  assert.ok(embed(once) === once, 'embedding twice changes the file')
  const stripped = SRC.slice(0, SRC.indexOf(BEGIN))
  assert.ok(embed(stripped) === SRC, 'appending to a file without the block reproduces plugin.js')
  assert.ok(SRC.trimEnd().endsWith(END))
  assert.equal(SRC.indexOf(BEGIN), SRC.lastIndexOf(BEGIN))
  assert.ok(block().includes(`export const QT_SHA256 = "${sha256Hex(REF.ayahs.join('\n'))}"`))
})

test('T9b QT block is pure ASCII (raw Arabic in one big module froze Chromium on import); per-surah access', () => {
  const blk = SRC.slice(SRC.indexOf(BEGIN), SRC.indexOf(END) + END.length)
  assert.ok(!/[^\x00-\x7f]/.test(blk), 'non-ASCII byte inside the QT block')
  assert.ok(blk.length > 1_000_000)
  assert.ok(!/QT_TEXT/.test(SRC), 'the single-string QT_TEXT shape is gone')
  assert.ok(/qtSurahs\.set\(k, QT\[k - 1\]\.split/.test(SRC), 'getSurahAyahs touches only QT[n-1]')
})

test('plugin: still exactly the 3 allowed import specifiers', () => {
  const specs = [...SRC.matchAll(/^import .* from '([^']+)'$/gm)].map((m) => m[1])
  assert.deepEqual(specs, ['@hermes/plugin-sdk', 'react', 'react/jsx-runtime'])
})

test('reading one surah leaves others encoded and the legacy decoder preserves every ayah', async () => {
  const fresh = await loadPlugin()
  const descriptor = index => Object.getOwnPropertyDescriptor(fresh.QT, index)
  assert.equal(typeof descriptor(0).get, 'function')
  assert.equal(typeof descriptor(1).get, 'function')
  const native = Object.getOwnPropertyDescriptor(Uint8Array, 'fromBase64')
  try {
    if (native) delete Uint8Array.fromBase64
    assert.equal(fresh.getSurahAyahs(1).length, 7)
    assert.equal(typeof descriptor(0).value, 'string')
    assert.equal(typeof descriptor(1).get, 'function')
    assert.ok(fresh.quranText() === REF.ayahs.join('\n'), 'UTF-8 fallback changed the reference text')
  } finally {
    if (native) Object.defineProperty(Uint8Array, 'fromBase64', native)
  }
})

test('malformed Base64 in the bundle falls back to markers', async () => {
  const source = SRC.replace(/(export const QT = lazySurahs\(\[\s*")[A-Za-z0-9+/]/, '$1!')
  assert.ok(source !== SRC)
  const fresh = await loadPlugin({ source })
  assert.equal(await fresh.verifyText(), fresh.MARKER_MODE)
})
