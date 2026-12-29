// hermes-quran · Phase 0 probe (throwaway). Plays 1 live MP3Quran station and 1 full surah.
// Install: copy this file to ~/.hermes/desktop-plugins/hermes-quran/plugin.js (folder name = id).
// Disk plugin rules: plain ESM, no JSX, only the three allowed imports below.
// Audio URLs are never hardcoded: both come from the MP3Quran v4 API at click time.
//
// Hook-free UI on purpose: the marketplace radio plugin (Sahil-SS9/hermes-agent-radio-plugin, MIT) reports
// that hook-based components from a disk plugin mount as silent nulls in the shipped Desktop release, and
// that a nested component in the status bar shows as an error badge. So components here use no hooks;
// live text is updated through ref callbacks. One small HooksTest checks the claim on this install.
// No static SDK import: a missing named export would fail the whole load. The SDK is probed at
// runtime with a guarded dynamic import of the allowed specifier instead.
import { useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

// Area ids as strings. Values: docs two-shells table (`sidebar.nav`, `statusBar.right`) and the
// marketplace plugin source (`routes`, `sidebar.nav`, `statusBar.right`). The probe prints the SDK's own
// constants next to these so a mismatch is visible.
const ROUTES_AREA = 'routes'
const SIDEBAR_NAV_AREA = 'sidebar.nav'
const STATUSBAR_RIGHT = 'statusBar.right'

const ID = 'hermes-quran'
const PAGE_PATH = '/hermes-quran'
const API = 'https://api.mp3quran.net/v4'
const WATCHDOG_MS = 15000 // same budget as the Radio plugin
const RETRY_DELAY_MS = 2000
const MAX_RETRIES = 1 // operator note: streams fail transiently (one HTTP 500 seen); retry once, then show the error

// The exact API requests. Query params differ per route: live check 9 Dec 2026 (curl):
//   GET /v4/radios/132?locale=ar                          -> 200 (locale accepted)
//   GET /v4/recitations/mahmoud-husary/r1/surahs/1         -> 200
//   GET /v4/recitations/mahmoud-husary/r1/surahs/1?locale=ar -> 400 unknown_parameter
// So the surah route must carry no query string. tests/probe.test.mjs pins both strings.
const RADIO_REQUEST = `${API}/radios/132?locale=ar`
const SURAH_REQUEST = `${API}/recitations/mahmoud-husary/r1/surahs/1`

// The two probe tracks. `resolve` asks the API for the URL; nothing here is a guessed media URL.
const TRACKS = [
  {
    key: 'live',
    live: true,
    title: 'إذاعة مباشرة: آيات السكينة',
    detail: 'MP3Quran · المحطة 132',
    resolve: async (signal) => {
      const body = await getJson(RADIO_REQUEST, signal)
      return body?.data?.stream_url
    }
  },
  {
    key: 'surah',
    live: false,
    title: 'سورة الفاتحة كاملة',
    detail: 'محمود خليل الحصري · حفص عن عاصم · مرتل',
    resolve: async (signal) => {
      const body = await getJson(SURAH_REQUEST, signal)
      return body?.data?.files?.original?.url
    }
  }
]

// Guarded ctx helpers. registerMany / setTimeout / addEventListener / onDispose are DOCS-ONLY;
// if the installed build lacks one, fall back to the plain browser API so the probe still loads
// and the facts box still says which ones were missing.
function laterFn(ctx) {
  if (typeof ctx.setTimeout === 'function') return (fn, ms) => ctx.setTimeout(fn, ms)
  return (fn, ms) => { const id = globalThis.setTimeout(fn, ms); return () => globalThis.clearTimeout(id) }
}
function listenFn(ctx) {
  if (typeof ctx.addEventListener === 'function') return (target, type, fn) => ctx.addEventListener(target, type, fn)
  return (target, type, fn) => { target.addEventListener(type, fn); return () => target.removeEventListener(type, fn) }
}
function onDispose(ctx, fn) {
  if (typeof ctx.onDispose === 'function') ctx.onDispose(fn)
  // shortcut: without onDispose there is no unload hook; the player then lives until the window closes.
}
function registerAll(ctx, contributions) {
  if (typeof ctx.registerMany === 'function') return ctx.registerMany(contributions)
  const offs = contributions.map((c) => ctx.register(c))
  return () => offs.forEach((off) => typeof off === 'function' && off())
}

const STATUS_TEXT = {
  idle: 'متوقف',
  loading: 'جارٍ التحميل…',
  retrying: 'تعذّر التشغيل، إعادة المحاولة مرة واحدة…',
  playing: 'يعمل الآن',
  paused: 'متوقف مؤقتاً',
  ended: 'انتهت التلاوة',
  error: 'خطأ'
}

async function getJson(url, signal) {
  const res = await fetch(url, { signal, credentials: 'omit', headers: { accept: 'application/json' } })
  if (!res.ok) throw new Error(`API ${res.status}`)
  return res.json()
}

// Tiny store (no SDK atom, no React hooks): get / set / listen.
function createStore(value) {
  const listeners = new Set()
  return {
    get: () => value,
    set: (next) => { value = next; for (const fn of [...listeners]) fn(value) },
    listen: (fn) => { listeners.add(fn); return () => listeners.delete(fn) }
  }
}

// Ref callback that keeps one DOM node in sync with a store, without hooks.
// Works with React 19 (cleanup returned) and React 18 (called again with null).
function bind(store, apply) {
  let stop = null
  return (node) => {
    stop?.(); stop = null
    if (!node) return
    const update = () => apply(node, store.get())
    update()
    stop = store.listen(update)
    return () => { stop?.(); stop = null }
  }
}

// One player for the whole plugin: starting track B stops track A.
function createPlayer(ctx) {
  const state = createStore({ key: null, status: 'idle', error: null, attempt: 0 })
  let audio = null
  let abort = null
  let cancelWatchdog = null
  let cancelRetry = null
  let token = 0 // bumps on every start/stop so stale events are ignored
  const later = laterFn(ctx)
  const listen = listenFn(ctx)

  const set = (patch) => state.set({ ...state.get(), ...patch })
  const clearTimers = () => {
    cancelWatchdog?.(); cancelWatchdog = null
    cancelRetry?.(); cancelRetry = null
  }
  const releaseAudio = () => {
    if (!audio) return
    audio.pause()
    audio.removeAttribute('src')
    audio.load() // drops the network connection of a live stream
  }

  function getAudio() {
    if (audio) return audio
    audio = new Audio()
    audio.preload = 'none'
    const on = (type, fn) => listen(audio, type, fn)
    // "playing" is the only event that marks success: a non-audio reply never fires it.
    on('playing', () => { cancelWatchdog?.(); cancelWatchdog = null; set({ status: 'playing', error: null }) })
    on('waiting', () => { if (state.get().status === 'playing') armWatchdog(token) })
    on('pause', () => { if (state.get().status === 'playing') set({ status: 'paused' }) })
    on('error', () => fail(token, mediaErrorText(audio.error)))
    on('ended', () => {
      const track = TRACKS.find((t) => t.key === state.get().key)
      if (track?.live) fail(token, 'انقطع البث المباشر')
      else { clearTimers(); set({ status: 'ended' }) }
    })
    return audio
  }

  function armWatchdog(myToken) {
    cancelWatchdog?.()
    cancelWatchdog = later(() => fail(myToken, 'لم يبدأ الصوت خلال 15 ثانية'), WATCHDOG_MS)
  }

  function fail(myToken, message) {
    if (myToken !== token) return
    const { key, attempt, status } = state.get()
    if (status === 'error' || status === 'idle') return
    clearTimers()
    abort?.abort(); abort = null
    releaseAudio()
    if (attempt < MAX_RETRIES) {
      set({ status: 'retrying', error: message, attempt: attempt + 1 })
      cancelRetry = later(() => load(key, myToken), RETRY_DELAY_MS)
    } else {
      set({ status: 'error', error: message })
    }
  }

  async function load(key, myToken) {
    if (myToken !== token) return
    const track = TRACKS.find((t) => t.key === key)
    set({ status: state.get().attempt > 0 ? 'retrying' : 'loading' })
    armWatchdog(myToken)
    abort = new AbortController()
    let url
    try {
      url = await track.resolve(abort.signal)
    } catch (err) {
      return fail(myToken, `تعذّر الوصول إلى MP3Quran (${err?.message ?? err})`)
    }
    if (myToken !== token) return
    if (typeof url !== 'string' || !url.startsWith('https://')) return fail(myToken, 'رابط صوت غير صالح من الواجهة')
    const el = getAudio()
    el.src = url // the API host may 301 to cdn.mp3quran.net; the media element follows it
    try {
      await el.play()
    } catch (err) {
      // NotAllowedError (autoplay policy) or NotSupportedError (codec / non-audio body)
      fail(myToken, `${err?.name ?? 'Error'}: ${err?.message ?? ''}`.trim())
    }
  }

  function start(key) {
    stop()
    token += 1
    set({ key, status: 'loading', error: null, attempt: 0 })
    void load(key, token)
  }

  function stop() {
    token += 1
    clearTimers()
    abort?.abort(); abort = null
    releaseAudio()
    set({ status: 'idle', error: null, attempt: 0 })
  }

  function toggle(key) {
    const s = state.get()
    const track = TRACKS.find((t) => t.key === key)
    if (s.key !== key || ['idle', 'error', 'ended'].includes(s.status)) return start(key)
    if (s.status === 'playing') {
      if (track.live) return stop() // live: pause = stop, so resume rejoins the live edge
      audio.pause()
      return
    }
    if (s.status === 'paused' && !track.live) {
      void audio.play().catch((err) => fail(token, `${err?.name ?? 'Error'}`))
      return
    }
    stop() // loading / retrying: a second click cancels
  }

  function dispose() {
    stop()
    audio = null
  }

  return { state, start, stop, toggle, dispose }
}

function mediaErrorText(error) {
  const codes = { 1: 'MEDIA_ERR_ABORTED', 2: 'MEDIA_ERR_NETWORK', 3: 'MEDIA_ERR_DECODE', 4: 'MEDIA_ERR_SRC_NOT_SUPPORTED' }
  if (!error) return 'خطأ في عنصر الصوت'
  return `${codes[error.code] ?? `code ${error.code}`}${error.message ? `: ${error.message}` : ''}`
}

// What the installed SDK actually handed us.
function probeSdk(ctx) {
  const facts = []
  const has = (label, value) => facts.push(`${label}: ${value ? 'نعم' : 'لا'}`)
  has('ctx.register', typeof ctx.register === 'function')
  has('ctx.registerMany', typeof ctx.registerMany === 'function')
  has('ctx.storage', typeof ctx.storage?.get === 'function')
  has('ctx.setTimeout', typeof ctx.setTimeout === 'function')
  has('ctx.addEventListener', typeof ctx.addEventListener === 'function')
  has('ctx.onDispose', typeof ctx.onDispose === 'function')
  has('ctx.i18n.register', typeof ctx.i18n?.register === 'function')
  try {
    ctx.i18n?.register?.({ en: { probe: 'i18n en' }, ar: { probe: 'i18n ar' } })
    facts.push(`ctx.i18n.t('probe'): ${ctx.i18n?.t?.('probe') ?? 'غير متاح'}`)
  } catch (err) {
    facts.push(`ctx.i18n.register threw: ${err?.message ?? err}`)
  }
  try {
    ctx.storage.set('probe', { ok: true })
    facts.push(`storage round-trip: ${ctx.storage.get('probe', null)?.ok === true ? 'نعم' : 'لا'}`)
  } catch (err) {
    facts.push(`storage threw: ${err?.message ?? err}`)
  }
  has('ctx.registerSettingsPage', typeof ctx.registerSettingsPage === 'function')
  const probeAudio = new Audio()
  facts.push(`audio/mpeg: ${probeAudio.canPlayType('audio/mpeg') || 'لا'}`)
  facts.push(`audio/ogg; codecs=opus: ${probeAudio.canPlayType('audio/ogg; codecs="opus"') || 'لا'}`)
  facts.push(`html lang/dir: ${document.documentElement.lang || '-'} / ${document.documentElement.dir || '-'}`)
  facts.push(`areas used: ${ROUTES_AREA}, ${SIDEBAR_NAV_AREA}, ${STATUSBAR_RIGHT}`)
  return facts
}

// Runtime SDK check. The docs say the loader allows static or dynamic imports of the three specifiers;
// if this dynamic form is refused, the line below says so and nothing else breaks.
async function probeSdkExports() {
  try {
    const sdk = await import('@hermes/plugin-sdk')
    const names = ['ROUTES_AREA', 'SIDEBAR_NAV_AREA', 'STATUSBAR_AREAS', 'useValue', 'atom', 'Button', 'SearchField', 'Popover', 'usePluginI18n', 'host']
    const lines = names.map((n) => `sdk.${n}: ${n in sdk ? 'نعم' : 'لا'}`)
    lines.push(`sdk.ROUTES_AREA = ${String(sdk.ROUTES_AREA)}`)
    lines.push(`sdk.SIDEBAR_NAV_AREA = ${String(sdk.SIDEBAR_NAV_AREA)}`)
    lines.push(`sdk.STATUSBAR_AREAS.right = ${String(sdk.STATUSBAR_AREAS?.right)}`)
    lines.push(`sdk export count: ${Object.keys(sdk).length}`)
    return lines
  } catch (err) {
    return [`dynamic import('@hermes/plugin-sdk') failed: ${err?.name ?? ''} ${err?.message ?? err}`]
  }
}

// Pure view model: what one track row shows for a given player state.
function rowView(s, track) {
  const mine = s.key === track.key
  const status = mine ? s.status : 'idle'
  const busy = status === 'loading' || status === 'retrying'
  return {
    status,
    button: status === 'playing' ? (track.live ? 'إيقاف' : 'إيقاف مؤقت') : busy ? 'إلغاء' : 'تشغيل',
    text: STATUS_TEXT[status] + (track.live && status === 'playing' ? ' · مباشر (بلا تقديم)' : ''),
    error: mine && s.error ? s.error : ''
  }
}

// No hooks: static markup, live text through bind() ref callbacks.
function TrackRow({ player, track }) {
  const view = (s) => rowView(s, track)
  return jsxs('div', {
    className: 'flex flex-col gap-1 rounded-md border p-3',
    style: { borderColor: 'var(--ui-stroke-secondary)' },
    children: [
      jsx('div', { className: 'font-medium', children: track.title }),
      jsx('div', { className: 'text-xs', style: { color: 'var(--ui-text-tertiary)' }, children: track.detail }),
      jsxs('div', {
        className: 'flex items-center gap-3 pt-1',
        children: [
          jsx('button', {
            type: 'button',
            className: 'rounded-md border px-3 py-1 text-sm',
            style: { borderColor: 'var(--ui-stroke-secondary)', color: 'var(--ui-text-secondary)' },
            onClick: () => player.toggle(track.key),
            ref: bind(player.state, (node, s) => { node.textContent = view(s).button })
          }),
          jsx('span', {
            className: 'text-sm',
            ref: bind(player.state, (node, s) => {
              const v = view(s)
              node.textContent = v.text
              node.style.color = v.status === 'error' ? 'var(--ui-accent)' : 'var(--ui-text-secondary)'
            })
          })
        ]
      }),
      jsx('div', {
        className: 'text-xs',
        style: { color: 'var(--ui-text-tertiary)' },
        ref: bind(player.state, (node, s) => { node.textContent = view(s).error })
      })
    ]
  })
}

// The one component WITH a hook. If hooks do not work for disk plugins on this install,
// this line stays blank (or shows an error) while the rest of the page still works.
function HooksTest() {
  const [text] = useState('hooks: OK')
  return jsx('span', { children: text })
}

function ProbePage({ player, facts }) {
  return jsxs('div', {
    dir: 'rtl',
    lang: 'ar',
    className: 'flex h-full flex-col gap-4 overflow-auto p-6 text-sm',
    style: { color: 'var(--ui-text-secondary)' },
    children: [
      jsx('h1', { className: 'text-lg font-semibold', children: 'القرآن الكريم · اختبار المرحلة 0' }),
      jsx('p', {
        style: { color: 'var(--ui-text-tertiary)' },
        children: 'مشغل واحد فقط: تشغيل أحد المقطعين يوقف الآخر. لا تشغيل تلقائي.'
      }),
      ...TRACKS.map((track) => jsx(TrackRow, { player, track }, track.key)),
      jsx('div', { className: 'text-xs', style: { color: 'var(--ui-text-tertiary)' }, children: 'المصدر: MP3Quran.net' }),
      jsxs('details', {
        dir: 'ltr',
        className: 'text-xs',
        style: { color: 'var(--ui-text-tertiary)' },
        children: [
          jsx('summary', { children: 'SDK probe facts' }),
          jsx('pre', {
            className: 'whitespace-pre-wrap pt-2',
            ref: bind(facts, (node, lines) => { node.textContent = lines.join('\n') })
          }),
          jsxs('div', {
            className: 'pt-2',
            children: ['hooks test (blank after the colon = hooks do not work here): ', jsx(HooksTest, {})]
          })
        ]
      })
    ]
  })
}

// Status-bar chip: returned as a plain element (render calls this function directly, never
// jsx(Component)), per the marketplace plugin's report that nested components show as an error badge there.
function statusChip(player) {
  return jsx('button', {
    type: 'button',
    className: 'px-1.5 text-[0.6875rem]',
    style: { color: 'var(--ui-text-tertiary)' },
    title: 'hermes-quran',
    onClick: () => {
      const s = player.state.get()
      if (s.key) player.toggle(s.key)
    },
    ref: bind(player.state, (node, s) => { node.textContent = s.status === 'playing' ? '⏸ قرآن' : '▶ قرآن' })
  })
}

export default {
  id: ID, // must equal the folder name under ~/.hermes/desktop-plugins/
  name: 'Hermes Quran (probe)',
  description: 'Phase 0 probe: one live MP3Quran station and one full surah.',
  defaultEnabled: true,
  register(ctx) {
    const player = createPlayer(ctx)
    onDispose(ctx, () => player.dispose())
    const facts = createStore(probeSdk(ctx))
    let alive = true
    onDispose(ctx, () => { alive = false })
    void probeSdkExports().then((lines) => { if (alive) facts.set([...facts.get(), ...lines]) })
    registerAll(ctx, [
      { id: 'page', area: ROUTES_AREA, data: { path: PAGE_PATH }, render: () => jsx(ProbePage, { player, facts }) },
      { id: 'nav', area: SIDEBAR_NAV_AREA, data: { path: PAGE_PATH, label: 'القرآن', codicon: 'radio-tower' } },
      // Status-bar widget like the built-in Radio. Classic: bottom bar, right cluster.
      // Redesign: no status bar; listed in the rail's System popover, Advanced mode only (DOCS-ONLY).
      { id: 'chip', area: STATUSBAR_RIGHT, order: 20, render: () => statusChip(player) }
    ])
  }
}
