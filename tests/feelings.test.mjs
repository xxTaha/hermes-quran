// v0.3 «بحسب الشعور»: data, Tanzil snippets, ayah-range playback, 404 fallback, privacy.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { FakeAudio, SRC, loadPlugin, makeCtx, fire, tick, nodes, text } from './harness.mjs'
import * as DATA from '../data/feelings.js'
import { TANZIL, readTanzil, block, embed, embeddedPick } from '../tools/embed-feelings.mjs'

const P = await loadPlugin()
const tanzil = readTanzil()

// Live reply shape, copied from GET /v4/recitations/mahmoud-husary/r1/surahs/2/ayah-timings?ayah=153-157 (9 Dec 2026).
const FIXTURE_2_153 = { data: { surah: 2, complete: true, ayahs: [[153, 5302180, 5322000], [154, 5323529, 5345360], [155, 5347561, 5374030], [156, 5374940, 5396710], [157, 5399689, 5419150]] }, meta: { catalogue_version: 17, locale: 'ar' } }

// ---- data ----------------------------------------------------------------------------------
test('feelings: 10 cards in the approved order with motif + hue; 08 and 10 styled like the rest', () => {
  assert.deepEqual(DATA.FEELINGS.map((f) => `${f.id} ${f.name}`),
    ['01 ضيق', '02 حزن', '03 قلق وخوف', '04 طمأنينة', '05 شكر', '06 رجاء وتوبة', '07 صبر', '08 غضب', '09 حيرة', '10 وحدة'])
  const motifs = new Set()
  for (const f of DATA.FEELINGS) {
    assert.match(f.hue, /^#[0-9A-F]{6}$/, f.id)
    assert.ok(f.motif && !motifs.has(f.motif), `unique motif ${f.id}`)
    motifs.add(f.motif)
    assert.match(SRC, new RegExp(`\\n  ${f.motif}: '`), `motif path for ${f.motif}`)
  }
})

test('feelings: every approved entry is present (per-card counts pin the pick sheet + surahquran list)', () => {
  const count = (id) => DATA.PICKS.filter((p) => p.feeling === id).length
  assert.deepEqual(DATA.FEELINGS.map((f) => [f.id, count(f.id)]),
    [['01', 9], ['02', 6], ['03', 7], ['04', 16], ['05', 5], ['06', 6], ['07', 3], ['08', 4], ['09', 3], ['10', 5]])
  const key = (p) => `${p.feeling} ${p.surah}:${p.whole ? 'all' : `${p.ayahFrom}-${p.ayahTo}`}`
  for (const k of ['01 21:87-88', '01 1:all', '01 2:255-255', '02 94:5-6', '02 65:7-7', '03 2:285-286', '03 113:all',
    '04 2:248-248', '04 48:26-26', '04 89:27-30', '04 3:126-126', '04 8:10-10', '04 13:28-29',
    '04 2:260-260', '04 28:25-25', '04 20:46-47', '04 6:13-13', '04 1:all', '04 2:255-255', '05 55:all', '06 71:10-12',
    '07 2:153-157', '07 103:all', '08 7:199-199', '09 18:10-10', '10 50:16-16', '10 18:28-28']) {
    assert.ok(DATA.PICKS.some((p) => key(p) === k), `missing ${k}`)
  }
})

test('feelings: every entry has a valid surah (1-114) and an ayah range inside that surah (Tanzil + fallback counts)', () => {
  const fallback = P.parseFallback()
  for (const p of DATA.PICKS) {
    const where = `${p.feeling} ${p.surah}:${p.ayahFrom}-${p.ayahTo}`
    assert.ok(Number.isInteger(p.surah) && p.surah >= 1 && p.surah <= 114, where)
    assert.ok(Object.keys(DATA.BASIS_LABEL).length && p.basis.length && p.basis.every((b) => b in DATA.BASIS_LABEL), where)
    assert.match(p.sourceUrl, /^https:\/\/(quran\.com|islamweb\.net|www\.islamweb\.net|islamqa\.info|sunnah\.com|surahquran\.com)\//, where)
    if (p.whole) { assert.equal(p.ayahFrom, undefined, where); continue }
    const count = fallback[p.surah - 1].ayahs
    assert.ok(tanzil.has(`${p.surah}:${count}`) && !tanzil.has(`${p.surah}:${count + 1}`), `ayah count agrees with Tanzil ${p.surah}`)
    assert.ok(Number.isInteger(p.ayahFrom) && Number.isInteger(p.ayahTo), where)
    assert.ok(p.ayahFrom >= 1 && p.ayahFrom <= p.ayahTo && p.ayahTo <= count, where)
  }
})

test('feelings: the plugin block equals data/feelings.js (generated, not hand-edited)', () => {
  assert.equal(embed(SRC, block()), SRC, 'run: node tools/embed-feelings.mjs')
  assert.deepEqual(P.FEELINGS.map(({ line2: { text: _t, ...l2 }, ...f }) => ({ ...f, line2: l2 })), DATA.FEELINGS)
  assert.deepEqual(P.PICKS, DATA.PICKS.map(embeddedPick))
  assert.deepEqual(P.BASIS_LABEL, DATA.BASIS_LABEL)
})

// ---- Tanzil ---------------------------------------------------------------------------------
test('Tanzil: bundled file is the verbatim download with its notice (6236 ayat, pinned sha256)', () => {
  const raw = readFileSync(TANZIL)
  assert.equal(createHash('sha256').update(raw).digest('hex'), 'b3638f5cf03e2b05e4000efc0e4b656aafb3cf6ed28f8770b6497c5b43c46089')
  assert.equal(tanzil.size, 6236)
  const s = raw.toString('utf8')
  assert.match(s, /PLEASE DO NOT REMOVE OR CHANGE THIS COPYRIGHT BLOCK/)
  assert.match(s, /Tanzil Quran Text \(Simple, Version 1\.1\)/)
})

test('Tanzil: every card snippet is byte-for-byte a whole-word slice of its ayah in the downloaded file', () => {
  const raw = readFileSync(TANZIL)
  for (const f of P.FEELINGS) {
    const { surah, ayah, words: [a, b], text: snip } = f.line2
    assert.ok(snip && snip.length > 0, f.id)
    const lineStart = raw.indexOf(Buffer.from(`\n${surah}|${ayah}|`, 'utf8')) + 1
    assert.ok(lineStart > 0 || (surah === 1 && ayah === 1), `line ${surah}:${ayah}`)
    const lineEnd = raw.indexOf(0x0a, lineStart)
    const line = raw.subarray(lineStart, lineEnd)
    const body = line.subarray(line.indexOf(0x7c, line.indexOf(0x7c) + 1) + 1)
    const expect = Buffer.from(body.toString('utf8').split(' ').slice(a, b + 1).join(' '), 'utf8')
    assert.ok(Buffer.from(snip, 'utf8').equals(expect), `snippet ${f.id} bytes`)
    assert.ok(body.indexOf(Buffer.from(snip, 'utf8')) >= 0, `snippet ${f.id} is a substring of the Tanzil line`)
    assert.ok(SRC.includes(JSON.stringify(snip)), `snippet ${f.id} embedded as-is`)
  }
})

// ---- pure range math --------------------------------------------------------------------------
test('rangeWindow: seek start = start of ayahFrom, stop = end of ayahTo (fixture); basmalah and repeats', () => {
  assert.deepEqual(P.rangeWindow(FIXTURE_2_153, 153, 157), { startMs: 5302180, endMs: 5419150 })
  assert.deepEqual(P.rangeWindow(FIXTURE_2_153, 155, 155), { startMs: 5347561, endMs: 5374030 })
  const withBasmalah = { data: { complete: true, ayahs: [[0, 137, 6665], [1, 7230, 37745], [2, 37900, 74145]] } }
  assert.deepEqual(P.rangeWindow(withBasmalah, 1, 2), { startMs: 7230, endMs: 74145 }, 'ayah 0 is not ayah 1')
  const repeated = { data: { complete: true, ayahs: [[5, 100, 200], [6, 210, 300], [6, 310, 400]] } }
  assert.deepEqual(P.rangeWindow(repeated, 5, 6), { startMs: 100, endMs: 400 }, 'an ayah read twice ends at its last reading')
  assert.equal(P.rangeWindow({ data: { ...FIXTURE_2_153.data, complete: false } }, 153, 157), null)
  assert.equal(P.rangeWindow(FIXTURE_2_153, 150, 157), null, 'missing start ayah')
  assert.equal(P.rangeWindow({ error: { code: 'not_found' } }, 1, 2), null)
})

test('rangeStep: stop at the end (40 ms slack), arm a timer in the last 400 ms', () => {
  assert.deepEqual(P.rangeStep(5419150, 5419150), { action: 'stop' })
  assert.deepEqual(P.rangeStep(5419120, 5419150), { action: 'stop' })
  assert.deepEqual(P.rangeStep(5419000, 5419150), { action: 'arm', delay: 150 })
  assert.deepEqual(P.rangeStep(5418000, 5419150), { action: 'none' })
})

test('timings request: exact URL, only ?ayah=a-b (no locale: live 400)', () => {
  assert.equal(P.timingsRequest('mahmoud-husary/r1', 2, 153, 157),
    'https://api.mp3quran.net/v4/recitations/mahmoud-husary/r1/surahs/2/ayah-timings?ayah=153-157')
  assert.ok(!/locale/.test(P.timingsRequest('x/r1', 1, 1, 2)))
})

test('afterPickEnd + labels', () => {
  assert.deepEqual(P.afterPickEnd({ repeat: 'one', sleepEnd: false, hasNext: true }), { action: 'replay' })
  assert.deepEqual(P.afterPickEnd({ repeat: 'next', sleepEnd: false, hasNext: true }), { action: 'next' })
  assert.deepEqual(P.afterPickEnd({ repeat: 'next', sleepEnd: false, hasNext: false }), { action: 'stop', reason: 'last' })
  assert.deepEqual(P.afterPickEnd({ repeat: 'one', sleepEnd: true, hasNext: true }), { action: 'stop', reason: 'sleep' })
  assert.equal(P.rangeLabel({ ayahFrom: 153, ayahTo: 157 }), 'الآيات 153–157')
  assert.equal(P.rangeLabel({ ayahFrom: 86, ayahTo: 86 }), 'الآية 86')
  assert.equal(P.rangeLabel({ whole: true }), 'السورة كاملة')
  assert.equal(P.basisLabel(['ayah', 'hadith']), 'آية · حديث')
})

// ---- player ---------------------------------------------------------------------------------
function timingsFetch(seen, { status = 200, body = FIXTURE_2_153 } = {}) {
  return async (url, init) => {
    seen.push({ url, init })
    if (url.includes('/ayah-timings')) {
      if (status !== 200) return { ok: false, status, json: async () => ({ error: { code: 'not_found' } }) }
      const m = /surahs\/(\d+)\/ayah-timings\?ayah=(\d+)-(\d+)$/.exec(url)
      if (Number(m[1]) === 2) return { ok: true, json: async () => body }
      const a = Number(m[2]); const b = Number(m[3])
      const ayahs = []; for (let i = a; i <= b; i++) ayahs.push([i, i * 10000, i * 10000 + 9000])
      return { ok: true, json: async () => ({ data: { surah: Number(m[1]), complete: true, ayahs } }) }
    }
    const m = /recitations\/([^/]+\/r\d)\/surahs\/(\d+)$/.exec(url)
    if (m) return { ok: true, json: async () => ({ data: { files: { original: { url: `https://files.example/${m[1]}/${m[2]}.mp3` } } } }) }
    return { ok: false, status: 404, json: async () => ({}) }
  }
}

async function setup(opts = {}) {
  const seen = []
  const Pl = await loadPlugin({ fetchImpl: timingsFetch(seen, opts) })
  const ctx = makeCtx(opts.storage ?? {})
  const sets = []
  const set = ctx.storage.set
  ctx.storage.set = (k, v) => { sets.push([k, v]); set(k, v) } // storage spy
  FakeAudio.all = []
  const player = Pl.createPlayer(ctx)
  return { P: Pl, ctx, player, s: player.s, seen, sets }
}
const flush = async () => { for (let i = 0; i < 5; i++) await tick() }
const PICK_2_153 = { feeling: '07', surah: 2, ayahFrom: 153, ayahTo: 157, basis: ['ayah'] }

test('range playback: timings first, then audio; seek to ayahFrom start; pause at ayahTo end', async () => {
  const env = await setup()
  await env.player.playPick(PICK_2_153, [PICK_2_153])
  await flush()
  assert.deepEqual(env.seen.map((x) => x.url), [
    'https://api.mp3quran.net/v4/recitations/mahmoud-husary/r1/surahs/2/ayah-timings?ayah=153-157',
    'https://api.mp3quran.net/v4/recitations/mahmoud-husary/r1/surahs/2'])
  for (const { init } of env.seen) assert.equal(init.credentials, 'omit')
  const a = FakeAudio.all[0]
  a.meta(7000)
  assert.equal(a.currentTime, 5302.18, 'seek to startMs of 153')
  a.fire('playing')
  assert.equal(env.s.status.get(), 'playing')
  assert.deepEqual({ ...env.s.range.get() }, { surah: 2, whole: false, ayahFrom: 153, ayahTo: 157, startMs: 5302180, endMs: 5419150, fallback: false })
  a.currentTime = 5400; a.fire('timeupdate')
  assert.equal(env.ctx.timers.filter((t) => t.live && t.ms === 150).length, 0, 'nothing armed far from the end')
  a.currentTime = 5419; a.fire('timeupdate')
  assert.equal(env.ctx.timers.filter((t) => t.live && t.ms === 150).length, 1, 'arms a 150 ms stop')
  fire(env.ctx, 150)
  assert.equal(env.s.status.get(), 'ended')
  assert.equal(a.paused, true, 'paused at endMs of 157')
  // ▶ again: the same range from its start
  env.player.toggle(); await flush()
  assert.equal(env.seen.filter((x) => x.url.includes('ayah-timings')).length, 2)
})

test('range playback: a timeupdate past the end stops at once; repeat one loops the range', async () => {
  const env = await setup({ storage: { 'local.repeat': 'one' } })
  await env.player.playPick(PICK_2_153, [PICK_2_153]); await flush()
  const a = FakeAudio.all[0]
  a.meta(7000); a.fire('playing')
  a.currentTime = 5419.2; a.fire('timeupdate')
  assert.equal(env.s.status.get(), 'playing', 'repeat one keeps playing')
  assert.equal(a.currentTime, 5302.18, 'back to the range start')
})

test('range playback: continue plays the next row of the open list; sleep end-of-surah stops at the range end', async () => {
  const env = await setup()
  const list = [PICK_2_153, { feeling: '07', surah: 39, ayahFrom: 10, ayahTo: 10, basis: ['ayah'] }]
  await env.player.playPick(PICK_2_153, list); await flush()
  let a = FakeAudio.all[0]
  a.meta(7000); a.fire('playing')
  a.currentTime = 5419.15; a.fire('timeupdate'); await flush()
  assert.equal(env.s.surahNo.get(), 39)
  assert.deepEqual([env.s.range.get().ayahFrom, env.s.range.get().startMs], [10, 100000])
  a = FakeAudio.all[0]
  a.meta(900); assert.equal(a.currentTime, 100)
  a.fire('playing')
  env.player.setSleep('end')
  a.currentTime = 109; a.fire('timeupdate')
  assert.equal(env.s.status.get(), 'ended')
  assert.equal(env.s.note.get(), 'sleepFired')
  assert.equal(env.s.sleep.get().mode, 'off')
})

test('range playback: prev returns to the range start; choosing a surah from the list leaves the range', async () => {
  const env = await setup()
  await env.player.playPick(PICK_2_153, [PICK_2_153]); await flush()
  const a = FakeAudio.all[0]
  a.meta(7000); a.fire('playing')
  a.currentTime = 5350; a.fire('timeupdate')
  env.player.prev()
  assert.equal(a.currentTime, 5302.18)
  env.player.start(5); await flush()
  assert.equal(env.s.range.get(), null)
})

test('404 fallback: no timings for this reciter -> the whole surah from 0:00 with «يبدأ التشغيل من أول السورة»', async () => {
  const env = await setup({ status: 404 })
  await env.player.playPick(PICK_2_153, [PICK_2_153]); await flush()
  assert.equal(env.seen[0].url, 'https://api.mp3quran.net/v4/recitations/mahmoud-husary/r1/surahs/2/ayah-timings?ayah=153-157')
  const a = FakeAudio.all[0]
  assert.equal(a.src, 'https://files.example/mahmoud-husary/r1/2.mp3')
  a.meta(7000)
  assert.equal(a.currentTime, 0)
  a.fire('playing')
  assert.equal(env.s.range.get().fallback, true)
  a.currentTime = 6000; a.fire('timeupdate')
  assert.equal(env.s.status.get(), 'playing', 'no range stop without timings')
  assert.equal(env.ctx.timers.filter((t) => t.live && t.ms < 500).length, 0)
})

test('fallback also on complete:false; the page shows the hint on the now-playing card and on the row', async () => {
  const seen = []
  const Pl = await loadPlugin({ fetchImpl: timingsFetch(seen, { body: { data: { ...FIXTURE_2_153.data, complete: false } } }) })
  const ctx = makeCtx()
  FakeAudio.all = []
  Pl.default.register(ctx)
  const page = () => ctx.regs.find((r) => r.area === 'routes').render()
  // open the feelings tab, card 07, click its first row
  const tab = nodes(page()).find((n) => n.props?.role === 'tab' && n.props.id === 'q-tab-feelings')
  tab.props.onClick()
  nodes(page()).find((n) => n.props?.['data-feeling'] === '07').props.onClick()
  const row = nodes(page()).find((n) => n.props?.className === 'q-row q-frow')
  row.props.onClick(); await flush()
  const a = FakeAudio.all[0]
  a.meta(7000); assert.equal(a.currentTime, 0)
  a.fire('playing')
  const t = text(page())
  assert.equal((t.match(/يبدأ التشغيل من أول السورة/g) ?? []).length, 2)
  ctx.disposers.forEach((fn) => fn())
})

// ---- UI + privacy ---------------------------------------------------------------------------
test('feelings tab: 10 ticket cards, footer and sources; a card opens its list (no auto-play); tab switch clears', async () => {
  const seen = []
  const Pl = await loadPlugin({ fetchImpl: timingsFetch(seen) })
  const ctx = makeCtx()
  FakeAudio.all = []
  Pl.default.register(ctx)
  const page = () => ctx.regs.find((r) => r.area === 'routes').render()
  const tabs = nodes(page()).filter((n) => n.props?.role === 'tab')
  assert.deepEqual(tabs.map((t) => text(t)), ['السور', 'بحسب الشعور', 'المصحف']) // v0.5b adds the mushaf tab
  assert.equal(tabs[0].props['aria-selected'], 'true')
  tabs[1].props.onClick()
  const grid = page()
  const cards = nodes(grid).filter((n) => n.props?.className === 'q-ticket')
  assert.equal(cards.length, 10)
  assert.equal(cards[7].props['aria-label'], 'غضب، بطاقة 8 من 10')
  assert.equal(cards[9].props.style['--f-hue'], '#4F7EA0')
  const t = text(grid)
  assert.match(t, /كيف تشعر الآن؟/)
  assert.match(t, /اقتراحات للاستماع والتدبّر، وليست فتوى ولا علاجًا\. · اختيارك لا يُحفظ ولا يُرسل إلى أي مكان\./)
  assert.match(t, /المراجع: islamqa\.info · islamweb\.net · sunnah\.com · surahquran\.com/)
  assert.match(t, /نص الآيات: Tanzil\.net/)
  cards.find((c) => c.props['data-feeling'] === '04').props.onClick()
  const detail = page()
  const rows = nodes(detail).filter((n) => n.props?.className === 'q-row q-frow')
  assert.equal(rows.length, 16)
  assert.match(text(detail), /طمأنينة/)
  const tags = nodes(detail).filter((n) => /\bq-basis\b/.test(n.props?.className ?? '')).map((n) => text(n))
  assert.ok(tags.includes('عالم') && tags.includes('آية') && tags.includes('موقع'))
  assert.ok(rows.some((r) => /سورة الفجر/.test(text(r)) && /الآيات 27–30/.test(text(r))), 'الفجر 27–30 row')
  assert.equal(FakeAudio.all.length, 0, 'choosing a card plays nothing')
  assert.equal(seen.filter((x) => x.url.includes('/recitations/')).length, 0)
  assert.equal(Pl.feelingUi.feeling.get(), '04')
  nodes(page()).find((n) => n.props?.role === 'tab' && n.props.id === 'q-tab-surahs').props.onClick()
  assert.equal(Pl.feelingUi.feeling.get(), null, 'cleared on tab switch')
  nodes(page()).find((n) => n.props?.role === 'tab' && n.props.id === 'q-tab-feelings').props.onClick()
  nodes(page()).find((n) => n.props?.['data-feeling'] === '02').props.onClick()
  ctx.disposers.forEach((fn) => fn())
  assert.equal(Pl.feelingUi.feeling.get(), null, 'cleared on dispose')
  assert.equal(Pl.feelingUi.tab.get(), 'surahs')
})

test('privacy: the chosen feeling is never persisted or sent (storage spy, request spy, no URL/history API)', async () => {
  const seen = []
  const Pl = await loadPlugin({ fetchImpl: timingsFetch(seen) })
  const ctx = makeCtx()
  const sets = []
  const set = ctx.storage.set
  ctx.storage.set = (k, v) => { sets.push([k, v]); set(k, v) }
  FakeAudio.all = []
  Pl.default.register(ctx)
  const page = () => ctx.regs.find((r) => r.area === 'routes').render()
  nodes(page()).find((n) => n.props?.id === 'q-tab-feelings').props.onClick()
  for (const f of Pl.FEELINGS) {
    nodes(page()).find((n) => n.props?.['data-feeling'] === f.id).props.onClick()
    const rows = nodes(page()).filter((n) => n.props?.className === 'q-row q-frow')
    rows[0].props.onClick(); await flush()
    FakeAudio.all.at(-1)?.fire('playing')
    nodes(page()).find((n) => n.props?.className === 'q-pill q-back').props.onClick()
  }
  const allowedKeys = new Set(['local.reciter', 'local.surah', 'local.volume', 'local.muted', 'local.repeat', 'local.surahs'])
  for (const [k, v] of sets) {
    assert.ok(allowedKeys.has(k), `unexpected storage key ${k}`)
    const dump = JSON.stringify(v)
    for (const f of Pl.FEELINGS) assert.ok(!dump.includes(f.name) && !dump.includes(`"${f.id}"`) && !dump.includes('feeling'), `feeling in storage ${k}`)
  }
  assert.ok(sets.some(([k]) => k === 'local.surah'), 'the spy saw the normal surah write')
  assert.ok(seen.length >= 10)
  for (const { url, init } of seen) {
    assert.ok(/^https:\/\/api\.mp3quran\.net\/v4\/recitations\/[^/]+\/r\d\/surahs\/\d+(\/ayah-timings\?ayah=\d+-\d+)?$/.test(url), url)
    assert.equal(init.body, undefined)
    for (const f of Pl.FEELINGS) assert.ok(!decodeURIComponent(url).includes(f.name))
  }
  assert.ok(!/\b(location|history)\.|pushState|replaceState|localStorage|sessionStorage|document\.cookie/.test(SRC), 'no URL/history/web storage API')
  ctx.disposers.forEach((fn) => fn())
})
