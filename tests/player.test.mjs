// Player + registration of desktop/plugin.js with stubbed Audio/fetch/ctx/React.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FakeAudio, loadPlugin, makeCtx, fire, tick, okFetch, nodes, text } from './harness.mjs'

async function setup({ storage = {}, fetchImpl, seen = [] } = {}) {
  const P = await loadPlugin({ fetchImpl: fetchImpl ?? okFetch(seen) })
  const ctx = makeCtx(storage)
  FakeAudio.all = []
  const player = P.createPlayer(ctx)
  return { P, ctx, player, seen, s: player.s }
}

// Start playing surah n and reach the `playing` state.
async function playing(env, n) {
  if (n) env.player.start(n); else env.player.toggle()
  await tick()
  const a = FakeAudio.all[0]
  a.fire('playing')
  return a
}

test('no auto-play: register + render create no audio, fetch nothing for audio, and show idle', async () => {
  const seen = []
  const P = await loadPlugin({ fetchImpl: okFetch(seen) })
  const ctx = makeCtx({ 'local.surah': 2, 'local.reciter': 'mishary-alafasy/r1' })
  FakeAudio.all = []
  P.default.register(ctx)
  const page = ctx.regs.find((r) => r.area === 'routes').render()
  ctx.regs.find((r) => r.area === 'statusBar.right').render()
  await tick()
  assert.equal(FakeAudio.all.length, 0, 'no Audio element until the user presses play')
  assert.equal(seen.filter((x) => x.url.includes('/recitations/')).length, 0)
  assert.match(text(page), /جاهز للتشغيل/)
  assert.match(text(page), /سورة البقرة/)
  assert.match(text(page), /العفاسي/)
})

test('registers page + rail button on /quran and a status-bar chip; root is rtl/ar region; style injected once', async () => {
  const P = await loadPlugin()
  const ctx = makeCtx()
  P.default.register(ctx)
  assert.equal(P.default.id, 'quran')
  assert.equal(P.default.name, 'Quran · القرآن')
  const by = Object.fromEntries(ctx.regs.map((r) => [r.area, r]))
  assert.deepEqual(Object.keys(by).sort(), ['routes', 'sidebar.nav', 'statusBar.right'])
  assert.equal(by.routes.data.path, '/quran')
  assert.equal(by['sidebar.nav'].data.path, '/quran')
  assert.equal(by['sidebar.nav'].data.label, 'Quran')
  assert.equal(by['sidebar.nav'].data.codicon, 'book')
  const root = by.routes.render()
  assert.equal(root.props.dir, 'rtl')
  assert.equal(root.props.lang, 'ar')
  assert.equal(root.props.role, 'region')
  assert.equal(root.props['aria-label'], 'مشغّل القرآن')
  assert.equal(document.head.nodes.filter((n) => n.id === 'quran-plugin-style').length, 1)
  ctx.disposers.forEach((fn) => fn())
  assert.equal(document.head.nodes.length, 0, 'dispose removes the style tag')
})

test('exact request URL per reciter (no locale), credentials omitted', async () => {
  const env = await setup()
  for (const r of env.P.RECITERS) {
    env.player.setReciter(r.id)
    env.player.start(1)
    await tick()
    env.player.toggle() // cancel the load (-> paused), so the next reciter change does not restart it
  }
  const urls = env.seen.map((x) => x.url)
  assert.deepEqual(urls, env.P.RECITERS.map((r) => `https://api.mp3quran.net/v4/recitations/${r.id}/surahs/1`))
  for (const { init } of env.seen) assert.equal(init.credentials, 'omit')
})

test('status becomes playing only on the `playing` event', async () => {
  const env = await setup()
  env.player.toggle()
  assert.equal(env.s.status.get(), 'loading')
  await tick()
  const a = FakeAudio.all[0]
  assert.equal(a.src, 'https://files.example/mahmoud-husary/r1/1.mp3')
  assert.equal(env.s.status.get(), 'loading')
  a.fire('playing')
  assert.equal(env.s.status.get(), 'playing')
})

test('one player: starting surah B reuses the single element and stops A', async () => {
  const env = await setup()
  const a = await playing(env, 1)
  env.player.start(2)
  await tick()
  assert.equal(FakeAudio.all.length, 1)
  assert.equal(a.src, 'https://files.example/mahmoud-husary/r1/2.mp3')
  assert.equal(env.s.surahNo.get(), 2)
})

test('seek is allowed on a surah once the duration is known; clamped to 0..duration', async () => {
  const env = await setup()
  const a = await playing(env, 1)
  env.player.seek(10)
  assert.equal(a.currentTime, 0, 'no seek before duration is known')
  a.meta(57)
  assert.equal(env.s.duration.get(), 57)
  env.player.seek(30)
  assert.equal(a.currentTime, 30)
  assert.equal(env.s.elapsed.get(), 30)
  env.player.seek(999)
  assert.equal(a.currentTime, 57)
})

test('volume: clamped 0..100, persisted after debounce, drag > 0 un-mutes; mute persisted', async () => {
  const env = await setup()
  const a = await playing(env, 1)
  env.player.setVolume(150)
  assert.equal(env.s.volume.get(), 100)
  assert.equal(env.ctx.store.get('local.volume'), undefined, 'debounced')
  fire(env.ctx, 300)
  assert.equal(env.ctx.store.get('local.volume'), 100)
  env.player.setVolume(-3)
  fire(env.ctx, 300)
  assert.equal(env.ctx.store.get('local.volume'), 0)
  env.player.toggleMute()
  assert.equal(env.s.volume.get(), 35)
  assert.equal(a.volume, 0.35)
  assert.equal(a.muted, false)
  fire(env.ctx, 300)
  assert.equal(env.ctx.store.get('local.volume'), 35)
  env.player.toggleMute()
  assert.equal(env.ctx.store.get('local.muted'), true)
  assert.equal(a.muted, true)
  env.player.setVolume(40)
  assert.equal(env.s.muted.get(), false)
  assert.equal(a.volume, 0.4)
  // Restore on the next start (after the debounced save).
  fire(env.ctx, 300)
  const restored = await setup({ storage: Object.fromEntries(env.ctx.store) })
  assert.equal(restored.s.volume.get(), 40)
  assert.equal(restored.s.muted.get(), false)
})

test('persisted reciter/surah/repeat restore idle; junk values fall back to defaults', async () => {
  const ok = await setup({ storage: { 'local.reciter': 'maher-muaiqly/r1', 'local.surah': 36, 'local.repeat': 'one' } })
  assert.equal(ok.s.reciterId.get(), 'maher-muaiqly/r1')
  assert.equal(ok.s.surahNo.get(), 36)
  assert.equal(ok.s.repeat.get(), 'one')
  assert.equal(ok.s.status.get(), 'idle')
  const junk = await setup({ storage: { 'local.reciter': 'x/../y', 'local.surah': 500, 'local.repeat': 'loop', 'local.volume': 'loud' } })
  assert.equal(junk.s.reciterId.get(), 'mahmoud-husary/r1')
  assert.equal(junk.s.surahNo.get(), 1)
  assert.equal(junk.s.repeat.get(), 'next')
  assert.equal(junk.s.volume.get(), 80)
  ok.player.setRepeat('off')
  assert.equal(ok.ctx.store.get('local.repeat'), 'off')
})

test('prev: > 3 s restarts the surah; <= 3 s goes to the previous surah and keeps playing', async () => {
  const env = await setup()
  const a = await playing(env, 5)
  a.meta(100)
  a.currentTime = 10; a.fire('timeupdate')
  env.player.prev()
  assert.equal(a.currentTime, 0)
  assert.equal(env.s.surahNo.get(), 5)
  env.player.prev()
  assert.equal(env.s.surahNo.get(), 4)
  assert.equal(env.s.status.get(), 'loading')
})

test('prev/next while idle only select (no auto-play); next disabled on 114', async () => {
  const env = await setup({ storage: { 'local.surah': 113 } })
  env.player.next()
  assert.equal(env.s.surahNo.get(), 114)
  assert.equal(env.s.status.get(), 'idle')
  env.player.next()
  assert.equal(env.s.surahNo.get(), 114)
  assert.equal(FakeAudio.all.length, 0)
})

test('repeat continue: end of surah plays the next one; on 114 it ends (no wrap)', async () => {
  const env = await setup()
  const a = await playing(env, 113)
  a.fire('ended')
  assert.equal(env.s.surahNo.get(), 114)
  await tick()
  a.fire('playing')
  a.fire('ended')
  assert.equal(env.s.status.get(), 'ended')
  assert.equal(env.s.surahNo.get(), 114)
})

test('repeat one replays from 0:00; repeat off ends', async () => {
  const env = await setup()
  env.player.setRepeat('one')
  const a = await playing(env, 1)
  a.currentTime = 50
  const plays = a.plays
  a.fire('ended')
  assert.equal(a.currentTime, 0)
  assert.equal(a.plays, plays + 1)
  env.player.setRepeat('off')
  a.fire('ended')
  assert.equal(env.s.status.get(), 'ended')
})

test('sleep end-of-surah overrides repeat once, then the timer is off', async () => {
  const env = await setup()
  env.player.setRepeat('one')
  const a = await playing(env, 1)
  env.player.setSleep('end')
  a.fire('ended')
  assert.equal(env.s.status.get(), 'ended')
  assert.equal(env.s.sleep.get().mode, 'off')
  assert.equal(env.s.note.get(), 'sleepFired')
  // Next round: repeat one applies again.
  env.player.toggle(); await tick(); a.fire('playing')
  const plays = a.plays
  a.fire('ended')
  assert.equal(a.plays, plays + 1)
})

test('sleep 15 min: countdown, then pause (keep position) and timer off', async () => {
  const env = await setup()
  const a = await playing(env, 2)
  a.meta(7540); a.currentTime = 120; a.fire('timeupdate')
  const realNow = Date.now
  let now = realNow()
  Date.now = () => now
  try {
    env.player.setSleep(15)
    assert.equal(env.s.sleepLeft.get(), 15 * 60000)
    now += 60000; fire(env.ctx, 1000)
    assert.equal(env.s.sleepLeft.get(), 14 * 60000)
    assert.equal(env.s.status.get(), 'playing')
    now += 14 * 60000; fire(env.ctx, 1000)
    assert.equal(env.s.status.get(), 'paused')
    assert.equal(a.paused, true)
    assert.equal(env.s.elapsed.get(), 120)
    assert.equal(env.s.sleep.get().mode, 'off')
    assert.equal(env.s.note.get(), 'sleepFired')
  } finally { Date.now = realNow }
})

test('reciter change while playing restarts the same surah at 0:00 with the new reciter', async () => {
  const env = await setup()
  const a = await playing(env, 2)
  a.meta(7540); a.currentTime = 300; a.fire('timeupdate')
  env.player.setReciter('mishary-alafasy/r1')
  assert.equal(env.s.elapsed.get(), 0)
  await tick()
  assert.equal(a.src, 'https://files.example/mishary-alafasy/r1/2.mp3')
  assert.equal(env.ctx.store.get('local.reciter'), 'mishary-alafasy/r1')
})

test('reciter change while paused swaps source, resets elapsed, does not play', async () => {
  const env = await setup()
  const a = await playing(env, 2)
  env.player.toggle() // pause
  assert.equal(env.s.status.get(), 'paused')
  const plays = a.plays
  env.player.setReciter('ahmad-ajmi/r1')
  await tick()
  assert.equal(env.s.status.get(), 'idle')
  assert.equal(env.s.elapsed.get(), 0)
  assert.equal(a.plays, plays)
  assert.equal(a.src, '')
})

test('error: one retry after 2 s, then error state; retry resumes at last position', async () => {
  const env = await setup()
  const a = await playing(env, 3)
  a.meta(1200); a.currentTime = 90; a.fire('timeupdate')
  a.error = { code: 2, message: 'net' }
  a.fire('error')
  assert.equal(env.s.status.get(), 'loading')
  fire(env.ctx, 2000); await tick()
  a.fire('error')
  assert.equal(env.s.status.get(), 'error')
  assert.equal(env.ctx.timers.filter((t) => t.live && t.ms === 2000).length, 0, 'no third attempt')
  env.player.retry(); await tick()
  a.meta(1200)
  assert.equal(a.currentTime, 90)
})

test('watchdog: no `playing` within 15 s counts as a failure; API failure ends in error after one retry', async () => {
  const env = await setup()
  env.player.toggle(); await tick()
  fire(env.ctx, 15000)
  assert.equal(env.s.error.get(), 'no playing event within 15 s')
  let calls = 0
  const bad = await setup({ fetchImpl: async () => { calls += 1; return { ok: false, status: 500 } } })
  bad.player.toggle(); await tick(); fire(bad.ctx, 2000); await tick()
  assert.equal(calls, 2)
  assert.equal(bad.s.status.get(), 'error')
  const http = await setup({ fetchImpl: async () => ({ ok: true, json: async () => ({ data: { files: { original: { url: 'http://x/1.mp3' } } } }) }) })
  http.player.toggle(); await tick(); fire(http.ctx, 2000); await tick()
  assert.equal(http.s.status.get(), 'error')
  assert.equal(FakeAudio.all.length, 0, 'a non-https URL is never assigned to the media element')
})

// v0.4 (bug 1): the bare route follows Accept-Language (Electron: en) -> «Al-Asr» in Arabic mode. Always ?locale=ar.
test('surah catalogue: fetched once with explicit ?locale=ar and cached; offline keeps the bundled list', async () => {
  const seen = []
  const P0 = await loadPlugin()
  const live = P0.parseFallback().map((s) => ({ number: s.n, name: s.name + '·', ayah_count: s.ayahs, revelation: s.makki ? 'makki' : 'madani' }))
  const env = await setup({ fetchImpl: async (url) => { seen.push(url); return { ok: true, json: async () => ({ data: live }) } } })
  await env.player.loadSurahs(); await env.player.loadSurahs()
  assert.deepEqual(seen, ['https://api.mp3quran.net/v4/surahs?locale=ar'])
  assert.equal(env.s.surahs.get()[0].name, 'الفاتحة·')
  assert.equal(env.ctx.store.get('local.surahs').length, 114)
  const cachedEnv = await setup({ storage: { 'local.surahs': env.ctx.store.get('local.surahs') } })
  assert.equal(cachedEnv.s.surahs.get()[0].name, 'الفاتحة·')
  const offline = await setup({ fetchImpl: async () => { throw new Error('offline') } })
  await offline.player.loadSurahs()
  assert.equal(offline.s.surahs.get().length, 114)
  assert.equal(offline.s.surahs.get()[0].name, 'الفاتحة')
})

test('status-bar chip: label, popover mini player (SDK Popover path); transport is an LTR island', async () => {
  // String stand-ins for the SDK Popover parts: rendered as plain elements, content always present.
  const P = await loadPlugin({ sdk: { Popover: 'Popover', PopoverTrigger: 'PopoverTrigger', PopoverContent: 'PopoverContent' } })
  const ctx = makeCtx({ 'local.surah': 2 })
  FakeAudio.all = []
  P.default.register(ctx)
  const chip = () => ctx.regs.find((r) => r.area === 'statusBar.right').render()
  assert.match(text(chip()), /Quran/)
  assert.doesNotMatch(text(chip()), /Quran · البقرة/)
  const chipRoot = chip()
  assert.equal(chipRoot.props.className, 'q-chip-root', 'chip stays host-native (no .q-root palette)')
  const pop = nodes(chipRoot).find((n) => n.type === 'PopoverContent')
  assert.match(pop.props.className, /\bq-pop\b/)
  assert.match(pop.props.className, /\bq-mini\b/)
  assert.equal(pop.props['data-q-theme'], 'light')
  assert.deepEqual(pop.props.style, { '--q-pct': 0, colorScheme: 'light' }) // v0.5a: colorScheme on every .q-pop
  const page = ctx.regs.find((r) => r.area === 'routes').render()
  const all = nodes(page)
  const transport = all.find((n) => n.props?.className === 'q-transport')
  const seek = all.find((n) => n.props?.className === 'o-meter')
  assert.equal(transport.props.dir, 'ltr')
  assert.equal(seek.props.dir, 'ltr')
  assert.equal(nodes(seek).filter(n => n.props?.type === 'range').length, 1)
  assert.equal(nodes(pop).find(n => n.props?.className === 'q-transport').props.dir, 'ltr')
  const play = all.find((n) => /q-play/.test(n.props?.className ?? ''))
  play.props.onClick(); await tick(); FakeAudio.all[0].fire('playing')
  assert.match(text(chip()), /Quran · البقرة/)
  const open = nodes(chip()).find((n) => n.props?.className === 'q-textbtn q-open')
  assert.equal(open.props.children, 'فتح المشغّل')
})

test('--q-pct steps with whole seconds, 0 while duration unknown, supplied to the mini player', async () => {
  const env = await setup()
  const a = await playing(env, 1)
  a.currentTime = 10; a.fire('timeupdate')
  assert.equal(env.s.pct.get(), 0, 'unknown duration -> 0')
  a.meta(40)
  assert.equal(env.s.pct.get(), 25)
  let changes = 0
  env.s.pct.listen(() => { changes += 1 })
  for (const t of [10.2, 10.5, 10.9]) { a.currentTime = t; a.fire('timeupdate') }
  assert.equal(changes, 0, 'no update inside the same second')
  a.currentTime = 11.1; a.fire('timeupdate')
  assert.equal(changes, 1)
  assert.equal(env.s.pct.get(), 27.5)
  const P = await loadPlugin({ sdk: { Popover: 'Popover', PopoverTrigger: 'PopoverTrigger', PopoverContent: 'PopoverContent' } })
  const ctx = makeCtx()
  P.default.register(ctx)
  const mini = () => nodes(ctx.regs.find(r => r.area === 'statusBar.right').render())
    .find(n => n.props?.className?.split(' ').includes('q-mini'))
  const route = ctx.regs.find(r => r.area === 'routes').render()
  const player = nodes(route).find(n => n.__props?.player).__props.player
  assert.equal(mini().props.style['--q-pct'], 0)
  player.s.duration.set(40)
  player.s.elapsed.set(11.1)
  assert.equal(mini().props.style['--q-pct'], 27.5)
})

test('theme watcher: detects from host colour, re-runs on mutation and colour-scheme change, disconnects on dispose', async () => {
  const P = await loadPlugin()
  let color = 'rgb(31, 35, 56)'
  const observers = []
  class MO { constructor(cb) { this.cb = cb; this.targets = []; this.on = true; observers.push(this) } observe(t) { this.targets.push(t) } disconnect() { this.on = false } }
  const mql = new EventTarget()
  const body = { tag: 'body' }
  const env = {
    document: { documentElement: { tag: 'html' }, body },
    getComputedStyle: () => ({ color }),
    MutationObserver: MO,
    matchMedia: (q) => { assert.equal(q, '(prefers-color-scheme: dark)'); return mql }
  }
  const ctx = makeCtx()
  const theme = P.atom('light')
  const w = P.createThemeWatcher(ctx, theme, env)
  w.start()
  assert.equal(theme.get(), 'light')
  assert.equal(observers.length, 1)
  assert.equal(observers[0].targets.length, 2, 'html and body observed')
  color = 'rgb(236, 238, 250)'
  observers[0].cb()
  assert.equal(theme.get(), 'dark')
  color = 'rgb(20, 20, 20)'
  mql.dispatchEvent(new Event('change'))
  assert.equal(theme.get(), 'light')
  w.attach({ parentElement: body }); w.attach(null)
  assert.equal(observers.length, 1, 'attach does not stack observers')
  w.dispose()
  assert.equal(observers[0].on, false, 'MutationObserver disconnected')
  color = 'rgb(255, 255, 255)'
  mql.dispatchEvent(new Event('change'))
  assert.equal(theme.get(), 'light', 'media listener removed')
})

test('every popover content wrapper carries q-pop + data-q-theme (portal-safe)', async () => {
  const P = await loadPlugin({ sdk: { Popover: 'Popover', PopoverTrigger: 'PopoverTrigger', PopoverContent: 'PopoverContent' } })
  const ctx = makeCtx()
  P.default.register(ctx)
  const page = ctx.regs.find((r) => r.area === 'routes').render()
  assert.equal(page.props['data-q-theme'], 'light')
  const pops = nodes(page).filter((n) => n.type === 'PopoverContent')
  assert.equal(pops.length, 3, 'reciter, repeat, sleep')
  for (const p of pops) { assert.match(p.props.className, /\bq-pop\b/); assert.equal(p.props['data-q-theme'], 'light') }
})

test('page: 114 rows with aria labels; search empty state; source line', async () => {
  const P = await loadPlugin()
  const ctx = makeCtx()
  P.default.register(ctx)
  const page = ctx.regs.find((r) => r.area === 'routes').render()
  const rows = nodes(page).filter((n) => n.props?.role === 'option')
  assert.equal(rows.length, 114)
  assert.equal(rows[0].props['aria-label'], 'سورة الفاتحة، رقم 1، مكية، 7 آيات')
  assert.equal(rows[0].props['aria-selected'], 'true')
  assert.equal(rows.filter((r) => r.props.tabIndex === 0).length, 1, 'roving tabindex: one tab stop')
  assert.match(text(page), /المصدر: MP3Quran\.net/)
})

test('disposal aborts both catalogues and prevents late responses from being cached', async () => {
  const calls = []
  const { player, ctx, s } = await setup({ fetchImpl: (url, { signal }) => new Promise(resolve => {
    calls.push({ signal, resolve, url })
  }) })
  const before = s.surahs.get()
  const live = before.map(x => ({ number: x.n, name: x.name + '·', ayah_count: x.ayahs, revelation: x.makki ? 'makki' : 'madani' }))
  const ar = player.loadSurahs()
  const en = player.loadSurahsEn()
  assert.equal(calls.length, 2)
  player.dispose()
  assert.ok(calls.every(call => call.signal?.aborted))
  for (const { resolve, url } of calls) {
    const data = url.endsWith('=ar') ? live : live.map(x => ({ ...x, name: 'Updated' }))
    resolve({ ok: true, json: async () => ({ data }) })
  }
  await Promise.all([ar, en])
  assert.ok(s.surahs.get() === before)
  assert.equal(ctx.store.has('local.surahs'), false)
  assert.equal(ctx.store.has('local.surahsEn'), false)
})

test('changing surah or reciter and disposal cancel pending timing requests and timers', async () => {
  const calls = []
  const { player, ctx, s } = await setup({ fetchImpl: (url, { signal }) => new Promise(resolve => {
    calls.push({ signal, resolve })
  }) })
  for (const change of [() => player.select(112), () => player.setReciter('ahmad-ajmi/r1'), () => player.dispose()]) {
    const pending = player.loadTimings()
    const call = calls.at(-1)
    assert.equal(call.signal.aborted, false)
    change()
    assert.equal(call.signal.aborted, true)
    assert.equal(ctx.timers.filter(t => t.live).length, 0)
    call.resolve({ ok: true, json: async () => ({ data: { ayahs: [[1, 0, 1000]] } }) })
    await pending
    assert.notEqual(s.timings.get().state, 'ok')
  }
  await player.loadTimings()
  assert.equal(calls.length, 3)
})
