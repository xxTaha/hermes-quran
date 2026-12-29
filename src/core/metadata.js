import { SURAHS_REQUEST, timingsRequest, TIMINGS_TIMEOUT_MS } from './config.js'
import { K } from './storage.js'
import { validLang } from './preferences.js'
import { parseSurahs, SURAHS_EN_REQUEST, parseSurahsEn } from './catalogue.js'
import { parseTimings } from './timings.js'

const JSON_TIMEOUT_MS = 10000

async function getJson(url, signal, timeoutMs = JSON_TIMEOUT_MS) {
  let reqSignal = signal
  let timerId = null
  let onOuterAbort = null
  if (timeoutMs > 0 && typeof AbortController === 'function') {
    const ctl = new AbortController()
    if (signal?.aborted) {
      ctl.abort(signal.reason)
    } else if (signal) {
      onOuterAbort = () => ctl.abort(signal.reason)
      signal.addEventListener('abort', onOuterAbort, { once: true })
    }
    timerId = globalThis.setTimeout(() => ctl.abort(new Error('timeout')), timeoutMs)
    timerId?.unref?.()
    reqSignal = ctl.signal
  }
  try {
    const res = await fetch(url, { signal: reqSignal, credentials: 'omit', headers: { accept: 'application/json' } })
    if (!res.ok) throw new Error(`API ${res.status}`)
    return await res.json()
  } finally {
    if (timerId !== null) globalThis.clearTimeout(timerId)
    if (onOuterAbort && signal) signal.removeEventListener('abort', onOuterAbort)
  }
}

// Catalogue requests live for the player session. Verse timings belong to one
// recording. Neither request should be cancelled by pausing the audio.
function createMetadata(s, surah, write, later) {
  const lifetime = new AbortController()
  const { signal } = lifetime
  let requested = false
  let requestedEn = false
  let pending = null

  async function loadSurahs() {
    if (signal.aborted || requested) return
    requested = true
    try {
      const list = parseSurahs(await getJson(SURAHS_REQUEST, signal))
      if (list && !signal.aborted) {
        s.surahs.set(list)
        write(K.surahs, list.map(x => ({
          number: x.n, name: x.name, ayah_count: x.ayahs,
          revelation: x.makki ? 'makki' : 'madani'
        })))
      }
    } catch { /* keep the cached or bundled list */ }
    if (s.lang.get() === 'en') await loadSurahsEn()
  }

  async function loadSurahsEn() {
    if (signal.aborted || requestedEn) return
    requestedEn = true
    try {
      const names = parseSurahsEn(await getJson(SURAHS_EN_REQUEST, signal))
      if (names && !signal.aborted) {
        s.surahsEn.set(names)
        write(K.surahsEn, names)
      }
    } catch { /* keep the cached or bundled names */ }
  }

  function setLang(lang) {
    const next = validLang(lang)
    if (signal.aborted || next === s.lang.get()) return
    s.lang.set(next)
    write(K.lang, next)
    if (next === 'en' && requested) void loadSurahsEn()
  }

  function cancelTimings() {
    if (!pending) return
    pending.cancelTimeout()
    pending.controller.abort()
    pending = null
    s.timings.set({ key: '', rows: null, state: 'idle' })
  }

  const offSurah = s.surahNo.listen(cancelTimings)
  const offReciter = s.reciterId.listen(cancelTimings)

  async function loadTimings({ force = false } = {}) {
    if (signal.aborted) return
    const n = s.surahNo.get()
    const reciter = s.reciterId.get()
    const key = reciter + '|' + n
    const current = s.timings.get()
    if (!force && current.key === key && current.state !== 'idle') return
    cancelTimings()
    const controller = new AbortController()
    const cancelTimeout = later(() => controller.abort(), TIMINGS_TIMEOUT_MS)
    pending = { controller, cancelTimeout }
    s.timings.set({ key, rows: null, state: 'loading' })
    let rows = null
    try {
      const url = timingsRequest(reciter, n, 1, surah().ayahs)
      const answer = await getJson(url, controller.signal, 0)
      if (!controller.signal.aborted && answer?.data?.complete !== false) rows = parseTimings(answer)
    } catch { /* no timing data: keep reading and whole-surah playback available */ }
    // A provider can still resolve after abort, even after switching A -> B -> A.
    if (pending?.controller !== controller) return
    cancelTimeout()
    pending = null
    s.timings.set({ key, rows, state: rows ? 'ok' : 'none' })
  }

  function dispose() {
    lifetime.abort()
    offSurah()
    offReciter()
    cancelTimings()
  }

  return { loadSurahs, loadSurahsEn, setLang, loadTimings, dispose }
}

export { getJson, createMetadata }
