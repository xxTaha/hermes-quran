// Shared harness: loads the REAL desktop/plugin.js with its three imports replaced by stubs
// (idea from the marketplace radio plugin's tests/desktop_harness.mjs). No network, no DOM, no React.
// Proves logic only. Real sound and real layout are proven only in Hermes Desktop.
import { readFileSync } from 'node:fs'

export const SRC = readFileSync(new URL('../desktop/plugin.js', import.meta.url), 'utf8')

export class FakeAudio extends EventTarget {
  constructor() {
    super(); FakeAudio.all.push(this)
    this.ended = false; this.seeking = false; this.playbackRate = 1
    this.paused = true; this.error = null; this._src = ''; this.currentTime = 0; this.duration = NaN
    this.volume = 1; this.muted = false; this.plays = 0
  }
  set currentTime(v) { this._time = v; this.ended = false }
  get currentTime() { return this._time }
  set src(v) { this._src = v; this.ended = false } get src() { return this._src }
  removeAttribute(n) { if (n === 'src') this._src = '' }
  load() {}
  play() { this.ended = false; this.paused = false; this.plays += 1; return Promise.resolve() }
  pause() { this.paused = true; this.dispatchEvent(new Event('pause')) }
  fire(type) {
    // At delivery of a natural ended event, both flags are true. A stale event
    // can still be dispatched explicitly with dispatchEvent after a seek.
    if (type === 'ended') { this.ended = true; this.paused = true }
    if (type === 'playing') { this.ended = false; this.paused = false }
    if (type === 'seeking' || type === 'seeked') this.seeking = type === 'seeking'
    this.dispatchEvent(new Event(type))
  }
  meta(duration) { this.duration = duration; this.fire('loadedmetadata'); this.fire('durationchange') }
}
FakeAudio.all = []

// Hooks are stubbed to their initial value: render = a pure function of the atoms at render time.
export const STUBS = `
const sdk = globalThis.__QURAN_SDK__ ?? {}
const useState = (v) => [typeof v === 'function' ? v() : v, () => {}]
const useEffect = sdk.testEffect ?? (() => {})
const useRef = sdk.testRef ?? ((v) => ({ current: v ?? null }))
const useSyncExternalStore = (subscribe, get) => get()
// A component's output keeps its input props as a hidden __props (v0.4 tests reach the player through it).
const jsx = (type, props) => {
  if (typeof type !== 'function') return { type, props }
  const out = type(props)
  if (out && typeof out === 'object' && !Array.isArray(out) && !out.__props) Object.defineProperty(out, '__props', { value: props })
  return out
}
const jsxs = jsx
`

export function fakeDocument() {
  const head = { nodes: [], append(n) { this.nodes.push(n); n._parent = this } }
  return {
    head,
    documentElement: { lang: 'en', dir: 'ltr' },
    getElementById: (id) => head.nodes.find((n) => n.id === id) ?? null,
    createElement: (tag) => ({ tag, id: '', textContent: '', remove() { head.nodes = head.nodes.filter((x) => x !== this) } })
  }
}

export async function loadPlugin({ fetchImpl, sdk = {}, source = SRC } = {}) {
  globalThis.Audio = FakeAudio
  globalThis.document = fakeDocument()
  globalThis.fetch = fetchImpl ?? okFetch()
  globalThis.__QURAN_SDK__ = sdk
  const body = source.replace(/^import .*$/gm, '')
  const url = 'data:text/javascript;base64,' + Buffer.from(STUBS + body).toString('base64') + '#' + Math.random()
  return import(url)
}

export function makeCtx(initial = {}) {
  const timers = []
  const store = new Map(Object.entries(initial))
  const regs = []
  const disposers = []
  return {
    timers, regs, disposers, store,
    register: (c) => { regs.push(c); return () => {} },
    registerMany: (cs) => { regs.push(...cs); return () => {} },
    onDispose: (fn) => disposers.push(fn),
    setTimeout: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return () => { t.live = false } },
    addEventListener: (target, type, fn) => { target.addEventListener(type, fn); return () => target.removeEventListener(type, fn) },
    storage: { get: (k, d) => (store.has(k) ? store.get(k) : d), set: (k, v) => store.set(k, v) },
    i18n: { register: () => {}, t: (k) => k }
  }
}

// Run every live timer with this delay (one round).
export function fire(ctx, ms) {
  for (const t of ctx.timers.filter((x) => x.live && x.ms === ms)) { t.live = false; t.fn() }
}
export const tick = () => new Promise((r) => setTimeout(r, 0))

export function okFetch(seen = []) {
  return async (url, init) => {
    seen.push({ url, init })
    const m = /recitations\/([^/]+\/r\d)\/surahs\/(\d+)$/.exec(url)
    if (m) return { ok: true, json: async () => ({ data: { files: { original: { url: `https://files.example/${m[1]}/${m[2]}.mp3` } } } }) }
    return { ok: false, status: 404, json: async () => ({}) }
  }
}

// Flatten a render tree (plain {type, props} objects) into a list of element nodes.
export function nodes(tree) {
  const out = []
  const walk = (n) => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) return n.forEach(walk)
    out.push(n)
    walk(n.props?.children)
  }
  walk(tree)
  return out
}
export const text = (tree) => {
  const parts = []
  const walk = (n) => {
    if (n === null || n === undefined || n === false) return
    if (typeof n === 'string' || typeof n === 'number') return parts.push(String(n))
    if (Array.isArray(n)) return n.forEach(walk)
    walk(n.props?.children)
  }
  walk(tree)
  return parts.join(' ')
}
