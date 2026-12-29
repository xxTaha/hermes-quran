// Offline checks for tests/fixtures/probe-plugin.js: React runtime, Audio, fetch and ctx are stubbed (idea from the
// marketplace radio plugin's tests/desktop_harness.mjs: load the real file with its imports replaced).
// Proves logic only (one player, one bounded retry, "playing" only on the playing event, hook-free
// live text). Real playback is proven only in Hermes Desktop.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const SRC = readFileSync(new URL('./fixtures/probe-plugin.js', import.meta.url), 'utf8')
const ALLOWED = new Set(['@hermes/plugin-sdk', 'react', 'react/jsx-runtime'])

test('imports only the three allowed specifiers (static and dynamic)', () => {
  const specs = [...SRC.matchAll(/^import\s[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1])
  assert.ok(specs.length > 0)
  for (const s of specs) assert.ok(ALLOWED.has(s), `bad import ${s}`)
  const dynamic = [...SRC.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1])
  for (const s of dynamic) assert.ok(ALLOWED.has(s), `bad dynamic import ${s}`)
  assert.equal([...SRC.matchAll(/\bimport\(/g)].length, dynamic.length, 'no computed dynamic import')
})

test('no hardcoded media URL: only the API base is in the file', () => {
  const urls = [...SRC.matchAll(/https:\/\/[^\s'"`]+/g)].map((m) => m[0])
  for (const u of urls) assert.ok(u.startsWith('https://api.mp3quran.net/v4'), `unexpected URL ${u}`)
})

test('only HooksTest uses a React hook', () => {
  const hooks = [...SRC.matchAll(/\buse[A-Z]\w*\(/g)].map((m) => m[0])
  assert.deepEqual(hooks, ['useState('])
  assert.match(SRC, /function HooksTest\(\) \{\n {2}const \[text\] = useState/)
})

// ---- harness ---------------------------------------------------------------
class FakeAudio extends EventTarget {
  constructor() { super(); FakeAudio.all.push(this); this.paused = true; this.error = null; this._src = '' }
  set src(v) { this._src = v } get src() { return this._src }
  removeAttribute(n) { if (n === 'src') this._src = '' }
  load() {}
  canPlayType() { return 'probably' }
  play() { this.paused = false; return Promise.resolve() }
  pause() { this.paused = true }
  fire(type) { this.dispatchEvent(new Event(type)) }
}
FakeAudio.all = []

const STUBS = `
const useState = (v) => [v, () => {}]
const jsx = (type, props) => (typeof type === 'function' ? type(props) : { type, props })
const jsxs = jsx
`

async function loadPlugin(fetchImpl) {
  globalThis.Audio = FakeAudio
  globalThis.document = { documentElement: { lang: '', dir: '' } }
  globalThis.fetch = fetchImpl
  const body = SRC.replace(/^import .*$/gm, '')
  const url = 'data:text/javascript;base64,' + Buffer.from(STUBS + body).toString('base64') + '#' + Math.random()
  return (await import(url)).default
}

function makeCtx() {
  const timers = []
  const store = new Map()
  const regs = []
  const disposers = []
  return {
    timers, regs, disposers,
    register: (c) => { regs.push(c); return () => {} },
    registerMany: (cs) => { regs.push(...cs); return () => {} },
    onDispose: (fn) => disposers.push(fn),
    setTimeout: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return () => { t.live = false } },
    addEventListener: (target, type, fn) => { target.addEventListener(type, fn); return () => target.removeEventListener(type, fn) },
    storage: { get: (k, d) => (store.has(k) ? store.get(k) : d), set: (k, v) => store.set(k, v) },
    i18n: { register: () => {}, t: (k) => k }
  }
}

// "Mount" a render tree: give every element a fake DOM node and call its ref, like React would.
function mount(tree) {
  const nodes = []
  const walk = (n) => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) return n.forEach(walk)
    const node = { type: n.type, props: n.props, textContent: typeof n.props?.children === 'string' ? n.props.children : '', style: {} }
    nodes.push(node)
    n.props?.ref?.(node)
    walk(n.props?.children)
  }
  walk(tree)
  return nodes
}

const fire = (ctx, ms) => { for (const t of ctx.timers.filter((x) => x.live && x.ms === ms)) { t.live = false; t.fn() } }
const tick = () => new Promise((r) => setTimeout(r, 0))

const okFetch = async (url) => ({
  ok: true,
  json: async () => url.includes('/radios/')
    ? { data: { stream_url: 'https://stream.example/live' } }
    : { data: { files: { original: { url: 'https://files.example/001.mp3' } } } }
})

async function setup(fetchImpl = okFetch) {
  const plugin = await loadPlugin(fetchImpl)
  const ctx = makeCtx()
  plugin.register(ctx)
  FakeAudio.all = [] // drop the canPlayType probe element; only the player's element counts below
  const page = mount(ctx.regs.find((r) => r.area === 'routes').render())
  const ui = {
    buttons: page.filter((n) => n.type === 'button'), // [live, surah]
    status: () => page.filter((n) => n.type === 'span' && n.props.className === 'text-sm').map((n) => n.textContent),
    page
  }
  return { plugin, ctx, ui }
}

test('registers route + nav (same path) and the status-bar widget, as plain area ids', async () => {
  const { ctx, ui } = await setup()
  const byArea = Object.fromEntries(ctx.regs.map((r) => [r.area, r]))
  assert.deepEqual(Object.keys(byArea).sort(), ['routes', 'sidebar.nav', 'statusBar.right'])
  assert.equal(byArea.routes.data.path, '/hermes-quran')
  assert.equal(byArea['sidebar.nav'].data.path, '/hermes-quran')
  assert.equal(byArea['sidebar.nav'].data.codicon, 'radio-tower')
  assert.equal(ui.page[0].props.dir, 'rtl')
  assert.equal(ui.page[0].props.lang, 'ar')
  // The status-bar render returns a plain element, not a nested component.
  const chip = byArea['statusBar.right'].render()
  assert.equal(chip.type, 'button')
})

test('status becomes playing only after the audio element fires "playing"', async () => {
  const { ui } = await setup()
  ui.buttons[1].props.onClick()
  await tick()
  const audio = FakeAudio.all[0]
  assert.equal(audio.src, 'https://files.example/001.mp3')
  assert.match(ui.status()[1], /جارٍ التحميل/)
  assert.equal(ui.buttons[1].textContent, 'إلغاء')
  audio.fire('playing')
  assert.match(ui.status()[1], /يعمل الآن/)
  assert.equal(ui.buttons[1].textContent, 'إيقاف مؤقت')
})

test('one player: starting the surah stops the live station', async () => {
  const { ui } = await setup()
  ui.buttons[0].props.onClick()
  await tick()
  FakeAudio.all[0].fire('playing')
  assert.match(ui.status()[0], /مباشر/)
  ui.buttons[1].props.onClick()
  await tick()
  assert.equal(FakeAudio.all.length, 1, 'a single audio element is reused')
  assert.equal(FakeAudio.all[0].src, 'https://files.example/001.mp3')
  assert.match(ui.status()[0], /متوقف/)
})

test('a media error retries once, then shows the error (no endless retry)', async () => {
  const { ctx, ui } = await setup()
  ui.buttons[0].props.onClick()
  await tick()
  const audio = FakeAudio.all[0]
  audio.error = { code: 4, message: 'not audio' }
  audio.fire('error')
  assert.match(ui.status()[0], /إعادة المحاولة/)
  fire(ctx, 2000)
  await tick()
  assert.equal(audio.src, 'https://stream.example/live')
  audio.fire('error')
  assert.match(ui.status()[0], /خطأ/)
  assert.ok(ui.page.some((n) => /MEDIA_ERR_SRC_NOT_SUPPORTED/.test(n.textContent)), 'reason is shown')
  assert.equal(ctx.timers.filter((t) => t.live && t.ms === 2000).length, 0, 'no third attempt queued')
})

test('API failure and bad URL both end in the error state after one retry', async () => {
  let calls = 0
  const { ctx, ui } = await setup(async () => { calls += 1; return { ok: false, status: 500 } })
  ui.buttons[1].props.onClick()
  await tick(); fire(ctx, 2000); await tick()
  assert.equal(calls, 2)
  assert.match(ui.status()[1], /خطأ/)

  const bad = await setup(async () => ({ ok: true, json: async () => ({ data: { files: { original: { url: 'http://x/1.mp3' } } } }) }))
  bad.ui.buttons[1].props.onClick()
  await tick(); fire(bad.ctx, 2000); await tick()
  assert.match(bad.ui.status()[1], /خطأ/)
})

test('watchdog: no "playing" within 15 s counts as a failure', async () => {
  const { ctx, ui } = await setup()
  ui.buttons[0].props.onClick()
  await tick()
  fire(ctx, 15000)
  assert.match(ui.status()[0], /إعادة المحاولة/)
})

test('SDK export probe failure is reported in the facts box, not thrown', async () => {
  const { ui } = await setup()
  await tick(); await tick()
  const pre = ui.page.find((n) => n.type === 'pre')
  assert.match(pre.textContent, /ctx\.register: نعم/)
  assert.match(pre.textContent, /dynamic import\('@hermes\/plugin-sdk'\) failed/) // no SDK in node
})

// Exact request strings, checked live on 9 Dec 2026 (curl, see PHASE0 §4):
//   radios/132?locale=ar -> 200; surahs/1 -> 200; surahs/1?locale=ar -> 400 unknown_parameter.
// Query params are per route in v4, so any drift (added locale, renamed param) must fail here, offline.
const EXPECTED_REQUESTS = {
  live: 'https://api.mp3quran.net/v4/radios/132?locale=ar',
  surah: 'https://api.mp3quran.net/v4/recitations/mahmoud-husary/r1/surahs/1'
}

test('requests exactly the live-verified API URLs (no query drift)', async () => {
  const seen = []
  const recFetch = async (url, init) => { seen.push({ url, init }); return okFetch(url) }
  const { ui } = await setup(recFetch)
  ui.buttons[0].props.onClick(); await tick()
  ui.buttons[1].props.onClick(); await tick()
  assert.deepEqual(seen.map((s) => s.url), [EXPECTED_REQUESTS.live, EXPECTED_REQUESTS.surah])
  // The surah route rejects every unknown query param (400), so it must have none.
  assert.equal(new URL(EXPECTED_REQUESTS.surah).search, '')
  // v4 uses `locale`, never `language` (language= is 400 on /radios, per the brief).
  for (const { url } of seen) assert.ok(!/[?&]language=/.test(url), url)
  for (const { init } of seen) assert.equal(init.credentials, 'omit')
})

test('missing DOCS-ONLY ctx helpers fall back: still registers, shows facts, and plays', async () => {
  const plugin = await loadPlugin(okFetch)
  const regs = []
  const ctx = { register: (c) => { regs.push(c); return () => {} } } // no registerMany/setTimeout/addEventListener/onDispose/storage/i18n
  plugin.register(ctx)
  assert.deepEqual(regs.map((r) => r.area).sort(), ['routes', 'sidebar.nav', 'statusBar.right'])
  FakeAudio.all = []
  const page = mount(regs.find((r) => r.area === 'routes').render())
  const pre = page.find((n) => n.type === 'pre')
  assert.match(pre.textContent, /ctx\.registerMany: لا/)
  assert.match(pre.textContent, /ctx\.setTimeout: لا/)
  const btn = page.filter((n) => n.type === 'button')[1]
  btn.props.onClick(); await tick()
  const audio = FakeAudio.all[0]
  audio.fire('playing') // listener attached through the addEventListener fallback
  assert.ok(page.some((n) => /يعمل الآن/.test(n.textContent)))
  // "playing" cancelled the real 15 s watchdog (setTimeout fallback), so node exits without waiting.
})

test('dispose stops playback and releases the stream', async () => {
  const { ctx, ui } = await setup()
  ui.buttons[0].props.onClick()
  await tick()
  const audio = FakeAudio.all[0]
  audio.fire('playing')
  ctx.disposers.forEach((fn) => fn())
  assert.equal(audio.paused, true)
  assert.equal(audio.src, '')
})
