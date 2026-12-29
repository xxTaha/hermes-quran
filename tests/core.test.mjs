// Pure core of desktop/plugin.js: search normalisation, time, prev/next/repeat rules, chip label, file rules.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SRC, loadPlugin } from './harness.mjs'

const P = await loadPlugin()
const SURAHS = P.parseFallback()

test('file rules: only the 3 allowed import specifiers, no dynamic import, no computed import', () => {
  const allowed = new Set(['@hermes/plugin-sdk', 'react', 'react/jsx-runtime'])
  const specs = [...SRC.matchAll(/^import\s[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1])
  assert.deepEqual(specs.sort(), [...allowed].sort())
  assert.equal([...SRC.matchAll(/\bimport\(/g)].length, 0)
})

test('file rules: the only URLs are the API base and the Tanzil attribution link (no hardcoded media host)', () => {
  const urls = [...SRC.matchAll(/https:\/\/[^\s'"`]+/g)].map((m) => m[0])
  assert.ok(urls.length > 0)
  // tanzil.net: the attribution link Tanzil's licence requires (a link the user may click, never fetched).
  for (const u of urls) assert.ok(u.startsWith('https://api.mp3quran.net/v4') || u === 'https://tanzil.net', `unexpected URL ${u}`)
  assert.ok(!/server\d+\.mp3quran|cdn\.mp3quran/.test(SRC.replace(/\/\/.*$/gm, '')), 'no media host in code')
})

test('file rules: only data variables and measured waveform/pin geometry are inline', () => {
  const inline = [...SRC.matchAll(/style:\s*\{([^}]*)\}/g)]
  assert.equal(inline.length, 6, 'voice, bars, pins, feeling hue, theme and mini progress')
  for (const m of inline) {
    const keys = [...m[1].matchAll(/(?:^|,)\s*(?:'([^']+)'|(\w+))\s*:/g)].map(k => k[1] ?? k[2])
    const line = SRC.slice(SRC.lastIndexOf('\n',m.index)+1,m.index)
    if (line.includes("className:'s-pin s-pin-'")) {
      assert.deepEqual(keys, ['left','top'])
      assert.match(m[1], /^left:100\*point\.x\/586\+'%',top:100\*\(point\.y\+dy\)\/254\+'%'$/)
    } else if (line.includes("className:'o-voice'") || line.includes('bars.current=Array.from')) {
      assert.deepEqual(keys, ['height'])
      assert.doesNotMatch(m[1], /url\(|var\(|#|;/)
    } else {
      assert.equal(keys.length, 1)
      assert.ok(['--q-pct','--f-hue','colorScheme'].includes(keys[0]), keys.join(' '))
    }
  }
  for (const token of ['--q-bg', '--q-bg-grad', '--q-accent-grad', '--q-raise', '--q-inset', '--q-r-card', '--q-r-pill', '--q-font-title', '--q-play']) {
    assert.match(SRC, new RegExp(`${token}:`), token)
  }
  assert.match(SRC, /\.q-root\[data-q-theme=dark\],\.q-pop\[data-q-theme=dark\]\{/)
  assert.match(SRC, /@media \(prefers-contrast:more\),\(forced-colors:active\)/)
  assert.match(SRC, /@media \(prefers-reduced-motion:no-preference\)/)
  // The host chip retains its percentage. Orbit reads the audio clock continuously.
  assert.match(SRC, /bar\?\.style\.setProperty\('--played',percent\+'%'\)/)
  assert.match(SRC, /root\.dataset\.progress=percent/)
  assert.doesNotMatch(SRC, /q-arc-fill|q-arc-input|q-timepill/)
  assert.match(SRC, /\.q-play\{[^}]*box-shadow:var\(--q-glow-ring\)/)
})

test('pctOf: 0..100, one decimal, 0 when duration unknown', () => {
  assert.equal(P.pctOf(30, 60), 50)
  assert.equal(P.pctOf(90, 60), 100)
  assert.equal(P.pctOf(-5, 60), 0)
  assert.equal(P.pctOf(10, 0), 0)
  assert.equal(P.pctOf(10, NaN), 0)
  assert.equal(P.pctOf(NaN, 60), 0)
  assert.equal(P.pctOf(1, 3), 33.3)
})

test('theme detection: light host text -> dark theme; dark host text -> light; junk -> light', () => {
  assert.equal(P.themeFromColor('rgb(236, 238, 250)'), 'dark')
  assert.equal(P.themeFromColor('rgb(255, 255, 255)'), 'dark')
  assert.equal(P.themeFromColor('rgba(31, 35, 56, 0.9)'), 'light')
  assert.equal(P.themeFromColor('rgb(0, 0, 0)'), 'light')
  assert.equal(P.themeFromColor('#ECEEFA'), 'dark')
  assert.equal(P.themeFromColor('#1f2338'), 'light')
  assert.equal(P.themeFromColor(''), 'light')
  assert.equal(P.themeFromColor('color(display-p3 1 1 1)'), 'light')
})

test('fallback list: 114 surahs, mushaf order, known anchors', () => {
  assert.equal(SURAHS.length, 114)
  assert.deepEqual(SURAHS[0], { n: 1, name: 'الفاتحة', ayahs: 7, makki: true })
  assert.deepEqual(SURAHS[1], { n: 2, name: 'البقرة', ayahs: 286, makki: false })
  assert.deepEqual(SURAHS[113], { n: 114, name: 'الناس', ayahs: 6, makki: true })
})

test('parseSurahs accepts the live API shape and rejects partial lists', () => {
  const body = { data: SURAHS.map((s) => ({ number: s.n, name: s.name, ayah_count: s.ayahs, revelation: s.makki ? 'makki' : 'madani' })) }
  assert.deepEqual(P.parseSurahs(body), SURAHS)
  assert.equal(P.parseSurahs({ data: body.data.slice(0, 113) }), null)
  assert.equal(P.parseSurahs({ error: 'x' }), null)
  assert.equal(P.parseSurahs(null), null)
})

test('normalizeAr: tashkeel, tatweel, alef forms, ta marbuta, alef maqsura, prefixes, Arabic digits', () => {
  assert.equal(P.normalizeAr('الْفَاتِحَة'), 'فاتحه')
  assert.equal(P.normalizeAr('سورة البقرة'), 'بقره')
  assert.equal(P.normalizeAr('إبراهيم'), 'ابراهيم')
  assert.equal(P.normalizeAr('أإآٱ'), 'اااا')
  assert.equal(P.normalizeAr('الضحى'), 'ضحي')
  assert.equal(P.normalizeAr('مـــريم'), 'مريم')
  assert.equal(P.normalizeAr('١١٤'), '114')
  assert.equal(P.normalizeAr('سورة ٢'), '2')
})

const names = (list) => list.map((s) => s.n)

test('search: Arabic names match across spelling forms', () => {
  assert.deepEqual(names(P.searchSurahs(SURAHS, 'الفاتحة')), [1])
  assert.deepEqual(names(P.searchSurahs(SURAHS, 'فاتحه')), [1])
  assert.deepEqual(names(P.searchSurahs(SURAHS, 'سورة البقرة')), [2])
  assert.deepEqual(names(P.searchSurahs(SURAHS, 'ابراهيم')), [14]) // إبراهيم
  assert.deepEqual(names(P.searchSurahs(SURAHS, 'عمران')), [3]) // آل عمران
  assert.deepEqual(names(P.searchSurahs(SURAHS, 'الضحى')), [93])
  assert.deepEqual(names(P.searchSurahs(SURAHS, 'الدخان')), [44]) // API name carries a shadda: الدّخان
  assert.equal(P.searchSurahs(SURAHS, 'zzz').length, 0)
  assert.equal(P.searchSurahs(SURAHS, '   ').length, 114)
})

test('search: numbers rank exact first, then numbers starting with it; Arabic-Indic digits too', () => {
  assert.deepEqual(names(P.searchSurahs(SURAHS, '2')), [2, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29])
  assert.deepEqual(names(P.searchSurahs(SURAHS, '11')).slice(0, 2), [11, 110])
  assert.deepEqual(names(P.searchSurahs(SURAHS, '11')), [11, 110, 111, 112, 113, 114])
  assert.deepEqual(names(P.searchSurahs(SURAHS, '١١٤')), [114])
  assert.deepEqual(names(P.searchSurahs(SURAHS, '115')), [])
})

test('fmtTime: Western digits, m:ss, h:mm:ss, unknown', () => {
  assert.equal(P.fmtTime(0), '0:00')
  assert.equal(P.fmtTime(42.9), '0:42')
  assert.equal(P.fmtTime(123), '2:03')
  assert.equal(P.fmtTime(7540), '2:05:40')
  assert.equal(P.fmtTime(NaN), '--:--')
  assert.ok(!/[٠-٩]/.test(P.fmtTime(7540)))
})

test('clampVolume: 0..100, rounds, junk -> 80', () => {
  assert.equal(P.clampVolume(-5), 0)
  assert.equal(P.clampVolume(150), 100)
  assert.equal(P.clampVolume(42.6), 43)
  assert.equal(P.clampVolume('x'), 80)
})

test('prev: > 3 s restarts the surah; <= 3 s goes back; nothing before surah 1', () => {
  assert.deepEqual(P.prevAction(3.5, 5), { action: 'restart' })
  assert.deepEqual(P.prevAction(2, 5), { action: 'go', surahNo: 4 })
  assert.deepEqual(P.prevAction(3, 1), { action: 'none' })
  assert.deepEqual(P.prevAction(10, 1), { action: 'restart' })
})

test('afterEnded: repeat modes, 114 + continue ends (no wrap), sleep end-of-surah overrides repeat', () => {
  assert.deepEqual(P.afterEnded({ surahNo: 5, repeat: 'next' }), { action: 'go', surahNo: 6 })
  assert.deepEqual(P.afterEnded({ surahNo: 114, repeat: 'next' }), { action: 'stop', reason: 'last' })
  assert.deepEqual(P.afterEnded({ surahNo: 5, repeat: 'one' }), { action: 'replay' })
  assert.deepEqual(P.afterEnded({ surahNo: 5, repeat: 'off' }), { action: 'stop', reason: 'off' })
  assert.deepEqual(P.afterEnded({ surahNo: 5, repeat: 'one', sleepEnd: true }), { action: 'stop', reason: 'sleep' })
  assert.deepEqual(P.afterEnded({ surahNo: 5, repeat: 'next', sleepEnd: true }), { action: 'stop', reason: 'sleep' })
})

test('chip label: «Quran» at rest, «Quran · name» while playing, names truncated at 16 chars', () => {
  assert.equal(P.chipLabel('idle', 'البقرة'), 'Quran')
  assert.equal(P.chipLabel('paused', 'البقرة'), 'Quran')
  assert.equal(P.chipLabel('error', 'البقرة'), 'Quran')
  assert.equal(P.chipLabel('playing', 'البقرة'), 'Quran · البقرة')
  assert.equal(P.chipLabel('buffering', 'البقرة'), 'Quran · البقرة')
  const long = 'اسم طويل جدا لسورة متخيلة'
  const label = P.chipLabel('playing', long)
  assert.equal(Array.from(label.split(' · ')[1]).length, 16)
  assert.ok(label.endsWith('…'))
  assert.equal(P.truncate('1234567890123456'), '1234567890123456')
})

test('ayah word and meta line follow DESIGN §4 (Western digits)', () => {
  assert.equal(P.ayahWord(7), 'آيات')
  assert.equal(P.ayahWord(286), 'آية')
  assert.equal(P.metaLine(SURAHS[0]), 'مكية · 7 آيات')
  assert.equal(P.metaLine(SURAHS[1]), 'مدنية · 286 آية')
})

test('reciters: 6, Hafs r1 codes, default Husary, defaults for repeat = continue', () => {
  assert.deepEqual(P.RECITERS.map((r) => r.id), [
    'mishary-alafasy/r1', 'ahmad-ajmi/r1', 'abdulrahman-sudais/r1', 'maher-muaiqly/r1', 'mahmoud-husary/r1', 'muhammad-minshawi/r1'
  ])
  assert.equal(P.DEFAULT_RECITER, 'mahmoud-husary/r1')
  assert.equal(P.DEFAULT_REPEAT, 'next')
  assert.equal(P.validReciter('evil/../x'), 'mahmoud-husary/r1')
})

test('exact request URLs: per reciter, no query string; catalogue route always carries an explicit locale', () => {
  for (const r of P.RECITERS) {
    const url = P.surahRequest(r.id, 1)
    assert.equal(url, `https://api.mp3quran.net/v4/recitations/${r.id}/surahs/1`)
    assert.equal(new URL(url).search, '')
  }
  // v0.4 bug 1: never the bare route (it follows Accept-Language); one locale per UI language.
  assert.equal(P.SURAHS_REQUEST, 'https://api.mp3quran.net/v4/surahs?locale=ar')
  assert.equal(P.surahsRequest('ar'), 'https://api.mp3quran.net/v4/surahs?locale=ar')
  assert.equal(P.surahsRequest('en'), 'https://api.mp3quran.net/v4/surahs?locale=en')
  assert.equal(P.surahsRequest('xx'), 'https://api.mp3quran.net/v4/surahs?locale=ar')
  assert.ok(!/['"`]https:\/\/api\.mp3quran\.net\/v4\/surahs['"`]/.test(SRC), 'no bare catalogue URL in the source')
})
