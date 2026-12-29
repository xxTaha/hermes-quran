// v1.0 release readiness behavioral tests: playback speed, exact position resume, Mushaf last-read & font scale,
// global keyboard shortcuts, Arabic search normalization, Tanzil header notice, and offline preview builder.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadPlugin, makeCtx, nodes, tick, SRC } from './harness.mjs'
import { buildOffline } from '../tools/build-preview.mjs'

test('release metadata matches the installer and both download buttons point to the single file', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
  const version = JSON.parse(read('package.json')).version
  assert.ok(SRC.split('\n', 1)[0].includes('v' + version + ':'))
  assert.ok(read('CHANGELOG.md').includes('## ' + version))
  assert.ok(read('docs/images/version.svg').includes('>v' + version + '</text>'))
  for (const name of ['README.md', 'README.ar.md']) {
    const doc = read(name)
    assert.ok(doc.includes('alt="v' + version + '"'))
    const download = 'https://github.com/xxTaha/hermes-quran/releases/latest/download/plugin.js'
    assert.ok(doc.includes(`href="${download}"><img`), name + ' download button')
    assert.ok(doc.includes(`](${download})`), name + ' installation link')
    assert.ok(doc.includes('/actions/workflows/checks.yml/badge.svg?branch=main'))
    for (const [, path] of doc.matchAll(/src="(docs\/images\/[^"]+)"/g)) assert.ok(readFileSync(new URL('../' + path, import.meta.url)).length)
  }
})

test('Desktop manifest and bilingual install links identify the same Git repository', async () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
  const manifest = read('plugin.yaml')
  const plugin = (await loadPlugin()).default
  assert.ok(manifest.split('\n').includes('name: ' + plugin.id))
  assert.ok(manifest.includes('version: "' + JSON.parse(read('package.json')).version + '"'))
  const repo = 'xxTaha/hermes-quran'
  assert.ok(manifest.includes('homepage: https://github.com/' + repo))
  const page = read('docs/install.html')
  assert.ok(page.includes('href="hermes://plugin/install?repo=' + repo + '"'))
  assert.ok(page.includes('https://github.com/' + repo + '/releases/latest/download/plugin.js'))
  for (const ar of [false, true]) {
    const doc = read(ar ? 'README.ar.md' : 'README.md')
    const url = 'https://xxtaha.github.io/hermes-quran/install.html' + (ar ? '?lang=ar' : '')
    assert.ok(doc.includes('href="' + url + '"><img'))
    assert.ok(doc.includes('](' + url + ')'))
    assert.ok(!doc.includes('href="hermes:'))
    assert.ok(doc.includes('Install from Git'))
  }
})

test('v1 playback speed: persists, clamps bounds, steps SPEEDS, applies immediately on audio & loadedmetadata', async () => {
  const P = await loadPlugin()
  assert.equal(P.K.rate, 'local.rate')
  assert.deepEqual(P.SPEEDS, [0.75, 1, 1.25, 1.5, 2])
  assert.equal(P.validRate(1.5), 1.5)
  assert.equal(P.validRate(0.1), 0.75)
  assert.equal(P.validRate(5), 2)
  for (const junk of [null, undefined, 'fast', 0, -1, NaN, Infinity]) assert.equal(P.validRate(junk), 1)

  const ctx = makeCtx({ 'local.rate': 1.5 })
  const p = P.createPlayer(ctx)
  assert.equal(p.s.rate.get(), 1.5)
  p.start(1)
  await tick()
  const a = p.audio()
  assert.equal(a.playbackRate, 1.5, 'applied immediately upon Audio creation')
  p.setRate(1.25)
  assert.equal(ctx.store.get('local.rate'), 1.25)
  assert.equal(a.playbackRate, 1.25)
  // Simulate a media element reset before loadedmetadata
  a.playbackRate = 1
  a.meta(120)
  assert.equal(a.playbackRate, 1.25, 're-applied on loadedmetadata')

  // Step down / up across bounds
  assert.equal(p.stepRate(-1), 1)
  assert.equal(p.stepRate(-1), 0.75)
  assert.equal(p.stepRate(-1), 0.75)
  for (let i = 0; i < 6; i++) p.stepRate(1)
  assert.equal(p.s.rate.get(), 2)
  p.dispose()
})

test('v1 exact playback resume: throttled save, pause save, clear on ended, restore without auto-play, corrupt storage safe', async () => {
  const P = await loadPlugin()
  assert.equal(P.K.pos, 'local.pos')
  for (const junk of [null, 'bad', 42, [], { surah: 0, time: 10 }, { surah: 115, time: 10 }, { surah: 2, time: -1 }, { surah: 2, time: NaN }]) {
    assert.equal(P.readPos(junk), null)
  }
  assert.deepEqual(P.readPos({ surah: 2, time: 134.24 }), { surah: 2, time: 134.2 })

  // Restore saved position on fresh player without auto-playing
  const ctx1 = makeCtx({ 'local.surah': 2, 'local.pos': { surah: 2, time: 134.2 } })
  const p1 = P.createPlayer(ctx1)
  assert.equal(p1.s.status.get(), 'idle')
  assert.equal(p1.s.elapsed.get(), 134.2)
  assert.equal(p1.audio(), null, 'must not create audio / auto-play on startup')

  // Pressing play seeks to restored position on loadedmetadata
  p1.toggle()
  await tick()
  const a1 = p1.audio()
  a1.meta(600)
  assert.equal(a1.currentTime, 134.2)
  a1.fire('playing')

  // Throttled timeupdate saves (~5s)
  a1.currentTime = 136
  a1.fire('timeupdate')
  assert.equal(ctx1.store.get('local.pos').time, 136)
  a1.currentTime = 137.5
  a1.fire('timeupdate')
  assert.equal(ctx1.store.get('local.pos').time, 136, 'throttled within 5s window')
  a1.currentTime = 141.5
  a1.fire('timeupdate')
  assert.equal(ctx1.store.get('local.pos').time, 141.5, 'saved after >=5s delta')

  // Pause saves immediately even inside throttle window
  a1.currentTime = 142.3
  a1.pause()
  assert.equal(ctx1.store.get('local.pos').time, 142.3)

  // Selecting another surah restores its saved pos if matching, else 0
  p1.s.status.set('idle')
  p1.select(3)
  assert.equal(p1.s.elapsed.get(), 0)
  p1.select(2)
  assert.equal(p1.s.elapsed.get(), 142.3)

  // Natural ended clears local.pos
  p1.toggle()
  await tick()
  const a2 = p1.audio()
  a2.meta(200)
  a2.fire('playing')
  p1.setRepeat('off')
  a2.fire('ended')
  assert.equal(ctx1.store.get('local.pos'), null)
  p1.dispose()
})

test('v1 mushaf last-read & fontScale: backwards-compatible book state, clamped 0.85..1.35, scales bookFit', async () => {
  const P = await loadPlugin()
  assert.deepEqual(P.readBook({ v: 1, open: true }), { v: 1, open: true })
  assert.deepEqual(P.readBook({ v: 1, open: true, surah: 2, ayah: 15 }), { v: 1, open: true, surah: 2, ayah: 15 })
  assert.deepEqual(P.readBook({ v: 1, open: true, surah: 999, ayah: -3 }), { v: 1, open: true })

  const ctx = makeCtx()
  const p = P.createPlayer(ctx)
  p.writeBook(true, 18, 42)
  assert.deepEqual(p.readBook(), { v: 1, open: true, surah: 18, ayah: 42 })
  p.writeBook(false, 18, 42)
  assert.deepEqual(p.readBook(), { v: 1, open: false, surah: 18, ayah: 42 })

  // Font scale clamps cleanly across 20 repeated clicks without float drift
  for (let i = 0; i < 20; i++) p.setFontScale(p.s.fontScale.get() + P.FONT_SCALE_STEP)
  assert.equal(p.s.fontScale.get(), 1.35)
  assert.equal(ctx.store.get('local.fontScale'), 1.35)
  for (let i = 0; i < 20; i++) p.setFontScale(p.s.fontScale.get() - P.FONT_SCALE_STEP)
  assert.equal(p.s.fontScale.get(), 0.85)
  assert.equal(ctx.store.get('local.fontScale'), 0.85)

  const base = P.bookFit(760, Infinity, 900, 1)
  const small = P.bookFit(760, Infinity, 900, 0.85)
  const large = P.bookFit(760, Infinity, 900, 1.35)
  assert.ok(small.fontPx < base.fontPx && base.fontPx < large.fontPx, `${small.fontPx} < ${base.fontPx} < ${large.fontPx}`)
  assert.deepEqual([P.bookFit(360, 900, 1000).W, P.bookFit(360, 900, 1000).lines], [328, 11])
  p.dispose()
})

test('v1 global keyboard shortcuts: arrows seek, [ ] speed, N P surah, ignores fields/contenteditable/dialogs/mushaf', async () => {
  const P = await loadPlugin()
  const ctx = makeCtx()
  const p = P.createPlayer(ctx)
  p.start(5)
  await tick()
  const a = p.audio()
  a.meta(300)
  a.fire('playing')
  a.currentTime = 100
  p.s.elapsed.set(100)

  const handler = P.QuranPage({ player: p }).props.onKeyDown
  const send = (key, props = {}) => {
    let prevented = false
    handler({ key, preventDefault() { prevented = true }, ...props })
    return prevented
  }

  // Seek ±5s and Shift ±30s
  assert.equal(send('ArrowRight'), true)
  assert.equal(p.s.elapsed.get(), 105)
  assert.equal(send('ArrowLeft', { shiftKey: true }), true)
  assert.equal(p.s.elapsed.get(), 75)

  // Ignored inside Mushaf / OrbitSky for arrows
  assert.equal(send('ArrowRight', { target: { closest: (sel) => sel.includes('.q-bk-region') } }), false)
  assert.equal(p.s.elapsed.get(), 75)

  // Ignored inside contenteditable
  assert.equal(send(']', { target: { isContentEditable: true } }), false)
  assert.equal(p.s.rate.get(), 1)

  // Speed [ and ]
  assert.equal(send(']'), true)
  assert.equal(p.s.rate.get(), 1.25)
  assert.equal(send('['), true)
  assert.equal(p.s.rate.get(), 1)
  assert.equal(send('[', { repeat: true }), true)
  assert.equal(p.s.rate.get(), 1, 'repeat ignored for speed')

  // N / P surah skip
  assert.equal(send('n'), true)
  assert.equal(p.s.surahNo.get(), 6)
  p.s.elapsed.set(0)
  p.s.status.set('idle')
  assert.equal(send('P'), true)
  assert.equal(p.s.surahNo.get(), 5)

  // SpeedButton renders in page
  const tree = P.QuranPage({ player: p })
  const speedBtn = nodes(tree).find((n) => typeof n.props?.className === 'string' && n.props.className.includes('q-speed-btn'))
  assert.ok(speedBtn, 'SpeedButton rendered')
  p.dispose()
})

test('v1 Arabic search edge cases: diacritics, hamza variants, digits', async () => {
  const P = await loadPlugin()
  const surahs = P.parseFallback()
  assert.equal(P.searchSurahs(surahs, 'اَلْبَقَرَةِ')[0]?.n, 2)
  assert.equal(P.searchSurahs(surahs, 'ال عمران')[0]?.n, 3)
  assert.equal(P.searchSurahs(surahs, 'الاسراء')[0]?.n, 17)
  assert.equal(P.searchSurahs(surahs, '١١٢')[0]?.n, 112)
  assert.equal(P.searchSurahs(surahs, '۱۱۲')[0]?.n, 112)
})

test('v1 licensing & offline preview: verbatim Tanzil notice in plugin/notices/SOURCES; offline preview has no esm.sh', () => {
  const header = SRC.slice(0, SRC.indexOf('/* QT:BEGIN */'))
  const license = readFileSync(new URL('../LICENSE', import.meta.url), 'utf8')
  const notices = readFileSync(new URL('../THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8')
  const sources = readFileSync(new URL('../SOURCES.md', import.meta.url), 'utf8')
  for (const [name, txt] of [['desktop/plugin.js', header], ['THIRD_PARTY_NOTICES.md', notices], ['SOURCES.md', sources]]) {
    assert.ok(txt.includes('Tanzil Quran Text (Simple, Version 1.1)'), `${name} missing Tanzil title`)
    assert.ok(txt.includes('CHANGING IT IS NOT ALLOWED'), `${name} missing no-modification clause`)
    assert.ok(txt.includes('http://tanzil.net/updates/'), `${name} missing updates URL`)
  }
  assert.ok(license.startsWith('MIT License'))
  assert.ok(license.trimEnd().endsWith('SOFTWARE.'))
  assert.ok(notices.includes('MP3Quran.net') && notices.includes('LICENSE-react.txt'))
  assert.ok(sources.includes('MP3Quran.net'))

  const offline = buildOffline()
  assert.doesNotMatch(offline, /https:\/\/esm\.sh/i, 'offline preview must not reference esm.sh')
  assert.match(offline, /<link rel="icon" href="data:,">/)
  assert.match(offline, /flex-wrap:\s*wrap/)
  assert.doesNotMatch(SRC, /data:image\/jpeg;base64/, 'moon texture must be procedural, not an embedded JPEG')
})

test('v1 hardening: strict httpsUrl, openExternal guard, multi-window BroadcastChannel, rate-aware range stop', async () => {
  const P = await loadPlugin()
  assert.equal(P.httpsUrl('https://files.example/1.mp3'), 'https://files.example/1.mp3')
  for (const bad of [null, '', 'http://files.example/1.mp3', 'https://user:pass@files.example/1.mp3', 'https://user@files.example/1.mp3', 'javascript:alert(1)', 'https://[bad']) {
    assert.equal(P.httpsUrl(bad), null, String(bad))
  }

  // openExternal delegates validated HTTPS URLs to ctx.os.openExternal and rejects unsafe URLs
  const opened = []
  const ctxA = makeCtx()
  ctxA.os = { openExternal: (u) => opened.push(u) }
  const ctxB = makeCtx()
  const pA = P.createPlayer(ctxA)
  const pB = P.createPlayer(ctxB)
  assert.equal(pA.openExternal('https://tanzil.net'), true)
  assert.equal(pA.openExternal('http://tanzil.net'), false)
  assert.equal(pA.openExternal('https://u:p@tanzil.net'), false)
  assert.deepEqual(opened, ['https://tanzil.net/'])

  // Multi-window BroadcastChannel: starting playback in pB pauses pA without ping-pong
  pA.start(1)
  await tick()
  pA.audio().meta(60)
  pA.audio().fire('playing')
  assert.equal(pA.s.status.get(), 'playing')
  pB.start(2)
  await tick()
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(pA.s.status.get(), 'paused')
  assert.equal(pB.s.status.get(), 'loading')
  pA.dispose()
  pB.dispose()

  // Playback-rate-aware range stop timer: at 2x speed, 150ms audio remaining -> 75ms wall-clock timer
  const P2 = await loadPlugin({
    fetchImpl: async (url) => {
      if (url.includes('/ayah-timings')) {
        return { ok: true, json: async () => ({ data: { surah: 2, complete: true, ayahs: [[153, 1000, 5000]] } }) }
      }
      return { ok: true, json: async () => ({ data: { files: { original: { url: 'https://files.example/2.mp3' } } } }) }
    }
  })
  const ctxR = makeCtx({ 'local.rate': 2 })
  const pR = P2.createPlayer(ctxR)
  await pR.playPick({ surah: 2, ayahFrom: 153, ayahTo: 153 })
  for (let i = 0; i < 4; i++) await tick()
  const aR = pR.audio()
  aR.meta(100)
  aR.fire('playing')
  aR.currentTime = 4.85 // 150ms left at 2x -> 75ms wall clock
  aR.fire('timeupdate')
  assert.equal(ctxR.timers.filter((t) => t.live && t.ms === 75).length, 1, 'range stop delay accounts for 2x playbackRate')
  pR.dispose()
})
