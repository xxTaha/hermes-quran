// Preview harness for desktop/plugin.js (v0.4). Runs the REAL plugin module in a plain browser page with a stub
// SDK, a fake Audio element and a fake fetch (no network except the pinned React CDN build). Preview only:
// the plugin itself never imports a CDN. Built into preview/index.html by tools/build-preview.mjs.
import * as Q from 'quran-plugin'
import { createRoot } from 'react-dom/client'
import { jsx } from 'react/jsx-runtime'

const DURATION = 1834 // 30:34, a mid-length surah
const errors = []
window.addEventListener('error', (e) => errors.push(String(e.message)))
window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)))
for (const level of ['error', 'warn']) { // React render warnings land here too (window.__quran.errors)
  const orig = console[level].bind(console)
  console[level] = (...args) => { errors.push(`${level}: ${args.map(String).join(' ').slice(0, 300)}`); orig(...args) }
}

// ---- fake audio: plays silently, reports `playing`, ticks time --------------------------------------
class FakeAudio extends EventTarget {
  constructor() {
    super()
    this._src = ''
    this.currentTime = 0
    this.duration = NaN
    this.readyState = 0
    this.paused = true
    this.seeking = false
    this.playbackRate = 1
    this.volume = 1
    this.muted = false
    this.error = null
  }
  set currentTime(t) { this._time = t; this.ended = false }
  get currentTime() { return this._time }
  set src(v) {
    this.stopTimers()
    this._src = v
    this.currentTime = 0
    this.duration = NaN
    this.readyState = 0
    this.paused = true
  }
  get src() { return this._src }
  removeAttribute(n) { if (n === 'src') this.src = '' }
  load() {}
  emit(type) { this.dispatchEvent(new Event(type)) }
  stopTimers() { clearTimeout(this.pending); clearInterval(this.timer) }
  play() {
    this.stopTimers()
    if (this.ended) this.currentTime = 0
    this.paused = false
    this.pending = setTimeout(() => {
      if (this.paused) return
      if (!(this.duration > 0)) {
        this.duration = DURATION
        this.readyState = 4
        this.emit('loadedmetadata')
        this.emit('durationchange')
      }
      this.emit('playing')
      if (this.paused) return
      this.timer = setInterval(() => {
        this.currentTime = Math.min(this.duration, this.currentTime + 0.25)
        this.emit('timeupdate')
        if (!this.paused && this.currentTime >= this.duration) {
          this.ended = true
          this.pause()
          this.emit('ended')
        }
      }, 250)
    }, 300)
    return Promise.resolve()
  }
  pause() { this.paused = true; this.stopTimers(); this.emit('pause') }
}
window.Audio = FakeAudio

// ---- fake API: the same shapes as the live MP3Quran v4 routes ------------------------------------------
let apiMode = 'normal' // 'english' = the server answers English to every catalogue request (bug 1)
const arList = () => Q.parseFallback().map((s) => ({ number: s.n, name: s.name, ayah_count: s.ayahs, revelation: s.makki ? 'makki' : 'madani' }))
const enList = () => Q.fallbackEn().map((name, i) => ({ ...arList()[i], name: i === 19 ? 'Ta\u00ADHa' : name }))
const requests = []
window.fetch = async (url) => {
  requests.push(String(url))
  const json = (body, status = 200) => ({ ok: status === 200, status, json: async () => body })
  if (/\/v4\/surahs\?locale=en$/.test(url)) return json({ data: enList() })
  if (/\/v4\/surahs\?locale=ar$/.test(url)) return json({ data: apiMode === 'english' ? enList() : arList() })
  if (/\/v4\/surahs(\?|$)/.test(url)) return json({ error: 'bare route not used' }, 400)
  // v0.5b: fake whole-surah timings (ayah 0 = basmalah, then evenly spread over DURATION); `timings=none` -> 404.
  const tm = /surahs\/(\d+)\/ayah-timings\?ayah=1-(\d+)$/.exec(url)
  if (tm && ui.timings !== 'none') {
    const n = Number(tm[2])
    const step = Math.floor((DURATION * 1000 - 4000) / n)
    return json({ data: { ayahs: [[0, 0, 4000], ...Array.from({ length: n }, (_, i) => [i + 1, 4000 + i * step, 4000 + (i + 1) * step - 200])] } })
  }
  if (/ayah-timings/.test(url)) return json({}, 404)
  const m = /recitations\/[^/]+\/r\d\/surahs\/(\d+)$/.exec(url)
  if (m) return json({ data: { files: { original: { url: `https://preview.invalid/${m[1]}.mp3` } } } })
  return json({}, 404)
}

// ---- ctx stub -----------------------------------------------------------------------------------------
function makeCtx(initial) {
  const store = new Map(Object.entries(initial))
  return {
    store,
    storage: { get: (k, d) => (store.has(k) ? store.get(k) : d), set: (k, v) => store.set(k, v) },
    setTimeout: (fn, ms) => { const id = setTimeout(fn, ms); return () => clearTimeout(id) },
    addEventListener: (t, type, fn) => { t.addEventListener(type, fn); return () => t.removeEventListener(type, fn) }
  }
}

Q.injectStyle()
const pageRoot = createRoot(document.getElementById('page'))
const chipRoot = createRoot(document.getElementById('chip'))
let player = null
let ctx = null
let mounts = 0
// v0.5c: the stored-open book plays its opening once per app session. The preview starts "later in the session"
// (instant open) so audits and screenshots see the resting book; ?intro=1 or the «open ▶» button shows the motion.
Q.bookSession.played = new URLSearchParams(location.search).get('intro') !== '1'
// v0.5a: `theme` = the host theme the watcher would detect; `pref` = the plugin's own Auto/Light/Dark switch.
// v0.5b: `tab` (surahs|feelings|mushaf), `surah` (1..114), `book` (open|closed), `timings` (ok|none).
const ui = { theme: 'light', pref: 'auto', lang: 'ar', width: 'wide', state: 'idle', tab: 'surahs', surah: '1', book: 'open', timings: 'ok' }

function mount(storage = {}) {
  player?.dispose()
  ctx = makeCtx({ 'local.lang': ui.lang, 'local.theme': ui.pref, 'local.surah': Number(ui.surah) || 1, 'local.book': { v: 1, open: ui.book === 'open' }, ...storage })
  player = Q.createPlayer(ctx)
  player.attachTheme = () => {}
  player.s.detected.set(ui.theme)
  // The in-page switch writes the pref; keep the preview toolbar in sync with it.
  player.s.themePref.listen?.((v) => { ui.pref = v; mark('pref', v) })
  // v0.5c fix: a new player = a new React tree (key), so no view keeps the old player's state.
  mounts += 1
  pageRoot.render(jsx(Q.QuranPage, { player }, `m${mounts}`))
  chipRoot.render(jsx(Q.StatusChip, { player }, `m${mounts}`))
  window.__quran = { player, ctx, requests, errors }
}

// Player states are set on the real atoms (the same ones the audio events drive).
const STATES = {
  idle: () => { player.s.status.set('idle'); player.s.elapsed.set(0); player.s.duration.set(0) },
  playing: () => { player.s.duration.set(DURATION); player.s.elapsed.set(611); player.s.status.set('playing') },
  paused: () => { player.s.duration.set(DURATION); player.s.elapsed.set(611); player.s.status.set('paused') },
  buffering: () => { player.s.duration.set(DURATION); player.s.elapsed.set(1225); player.s.status.set('buffering') },
  error: () => { player.s.error.set('preview: MEDIA_ERR_NETWORK'); player.s.status.set('error') },
  'range-ended': () => {
    player.s.range.set({ surah: 2, whole: false, ayahFrom: 153, ayahTo: 157, fallback: false, startMs: 5302180, endMs: 5419150 })
    player.s.surahNo.set(2); player.s.duration.set(7000); player.s.elapsed.set(5419); player.s.status.set('ended')
  }
}

// v0.3 screenshot bugs, one scenario each.
const SCENARIOS = {
  none: () => {},
  'bug1-names': () => { apiMode = 'english'; mount({ 'local.surah': 103, 'local.surahs': enList() }); void player.loadSurahs() },
  'bug2-pills': () => { player.setRepeat('next'); player.setSleep(15); STATES.playing() },
  'bug3-wide': () => { setWidth('wide'); player.setRepeat('next'); STATES.playing() },
  'bug4-top': () => { document.querySelector('.q-root')?.scrollTo?.(0, 0); Q.feelingUi.tab.set('feelings') },
  'bug5-rows': () => { Q.feelingUi.tab.set('surahs'); player.s.surahNo.set(103) },
  // v0.5b check: opening the mushaf while surah 2 plays at 10:11 shows the current ayah's page, tinted.
  'follow-2': () => {
    Object.assign(ui, { surah: '2', book: 'open', timings: 'ok', tab: 'mushaf' })
    mount(); Q.feelingUi.tab.set('mushaf'); STATES.playing()
    for (const g of ['surah', 'book', 'timings', 'tab']) mark(g, ui[g])
  }
}

// v0.5c book motion. bk/turn press the real controls in the page (cover button, ‹ next / prev ›), waiting until the
// book is at rest; motion forces reduced motion; freeze pauses the next turn at 25/50/75 % for mid-turn screenshots.
const book = () => document.querySelector('.q-bk-book')
function whenBook(state, fn, tries = 60) {
  if (book()?.dataset.bk === state) return fn()
  if (tries > 0) setTimeout(() => whenBook(state, fn, tries - 1), 50)
}
// Freeze for open/close: the cover and book are CSS transitions, so pause them through the Web Animations API at
// freeze × the §3 timeline (1400 ms open, 900 ms close). The plugin skips its safety timer while frozen.
const freezeTransitions = (total) => {
  const f = Q.bookMotion.freeze.get()
  if (f === null) return
  setTimeout(() => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = f * total } }, 40)
}
const BOOK_ACTIONS = {
  bk: {
    open: () => { Q.feelingUi.tab.set('mushaf'); whenBook('closed', () => { document.querySelector('.q-bk-cover')?.click(); freezeTransitions(1400) }) },
    close: () => whenBook('open', () => { document.querySelector('.q-bk-controls [aria-label="' + Q.T(ui.lang).bkClose + '"]')?.click(); freezeTransitions(900) })
  },
  turn: {
    next: () => whenBook('open', () => document.querySelector('.q-bk-controls .q-bk-btn')?.click()),
    prev: () => whenBook('open', () => [...document.querySelectorAll('.q-bk-controls .q-bk-btn')].pop()?.click())
  },
  motion: { auto: () => Q.bookMotion.reduced.set(null), reduce: () => Q.bookMotion.reduced.set(true) },
  freeze: { off: () => Q.bookMotion.freeze.set(null), 25: () => Q.bookMotion.freeze.set(0.25), 50: () => Q.bookMotion.freeze.set(0.5), 75: () => Q.bookMotion.freeze.set(0.75) }
}

const WIDTHS = { wide: 1120, narrow: 760, '360': 360 }
function setWidth(w) {
  ui.width = w
  for (const id of ['frame', 'bar']) document.getElementById(id).style.width = `${WIDTHS[w]}px`
  mark('width', w)
}
function mark(group, value) {
  for (const b of document.querySelectorAll(`[data-group="${group}"]`)) b.setAttribute('aria-pressed', String(b.dataset.value === value))
}
function apply(group, value) {
  if (group === 'theme') { ui.theme = value; player.s.detected.set(value); document.body.dataset.host = value }
  if (group === 'pref') { ui.pref = value; player.setThemePref(value) }
  if (group === 'lang') { ui.lang = value; player.setLang(value) }
  if (group === 'width') return setWidth(value)
  if (group === 'state') {
    if (!Object.hasOwn(STATES, value)) return
    ui.state = value
    STATES[value]()
  }
  if (group === 'tab') { ui.tab = value; Q.feelingUi.tab.set(value) }
  if (group === 'surah') { ui.surah = value; player.select(Number(value)) }
  if (group === 'book' || group === 'timings') { ui[group] = value; mount(); Q.feelingUi.tab.set(ui.tab) }
  if (group === 'scenario') { apiMode = 'normal'; SCENARIOS[value]() }
  if (BOOK_ACTIONS[group]) { BOOK_ACTIONS[group][value]?.(); if (group === 'bk' || group === 'turn') return }
  mark(group, value)
}

document.getElementById('controls').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-group]')
  if (b) apply(b.dataset.group, b.dataset.value)
})

// URL state (?theme=dark&pref=light&lang=en&width=360&state=playing&scenario=bug2-pills) for repeatable screenshots.
const q = new URLSearchParams(location.search)
for (const g of ['surah', 'book', 'timings']) if (q.get(g)) ui[g] = q.get(g) // read before the first mount
mount()
for (const g of ['theme', 'pref', 'lang', 'width', 'tab', 'state', 'scenario', 'motion', 'freeze']) {
  const v = q.get(g)
  if (v) apply(g, v)
  else mark(g, ui[g] ?? (g === 'motion' ? 'auto' : g === 'freeze' ? 'off' : 'none'))
}
// ?turn=next|prev (after ?freeze=50 for a frozen mid-turn) and ?bk=open|close run once the book is ready.
for (const g of ['bk', 'turn']) if (q.get(g)) setTimeout(() => apply(g, q.get(g)), 400)
for (const g of ['surah', 'book', 'timings']) mark(g, ui[g])
if (!q.get('width')) setWidth('wide')
document.body.dataset.ready = 'true'
