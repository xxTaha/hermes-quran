import {
  surahRequest, reciterName, WATCHDOG_MS, RETRY_DELAY_MS, MAX_RETRIES, BUFFER_SHOW_MS,
  VOLUME_SAVE_MS, SURAH_COUNT, DEFAULT_RECITER, DEFAULT_REPEAT, DEFAULT_RATE, validRate, stepRate
} from './config.js'
import { POS_SAVE_INTERVAL_S, readPos, DEFAULT_FONT_SCALE, clampFontScale, K } from './storage.js'
import { DEFAULT_LANG, validLang, DEFAULT_THEME_PREF, validThemePref, resolveTheme } from './preferences.js'
import { parseFallback, parseSurahs, fallbackEn, parseSurahsEn } from './catalogue.js'
import { httpsUrl, mediaErrorText, clampVolume, clampSurah, validReciter, validRepeat, reciterOf, prevAction, afterEnded, pctOf } from './playback.js'
import { cleanPick, createRangeQueue } from './ranges.js'
import { atom, laterFn, listenFn, asCancel } from './state.js'
import { getJson, createMetadata } from './metadata.js'
import { createSleepTimer } from './sleep.js'
import { createPracticeLoop } from './practice.js'
import { readBook } from '../mushaf/layout.js'

// ---------------------------------------------------------------------------------------------
// Player: one Audio element per plugin instance, one set of atoms shared by page and chip.
// ---------------------------------------------------------------------------------------------
const ACTIVE = new Set(['loading', 'playing', 'buffering'])
const PLAYBACK_CHANNEL = 'hermes:quran:playback'

export function createPlayer(ctx) {
  const later = (fn, ms) => asCancel(laterFn(ctx)(fn, ms))
  const listen = listenFn(ctx)
  const read = (k, d) => { try { const v = ctx.storage?.get?.(k, d); return v === undefined || v === null ? d : v } catch { return d } }
  const write = (k, v) => { try { ctx.storage?.set?.(k, v) } catch { /* storage is best effort */ } }

  const cached = parseSurahs(read(K.surahs, null))
  const initSurah = clampSurah(read(K.surah, 1))
  const initReciter = validReciter(read(K.reciter, DEFAULT_RECITER))
  const savedPos = readPos(read(K.pos, null), initReciter)
  const initElapsed = savedPos && savedPos.surah === initSurah && savedPos.time > 0 ? savedPos.time : 0
  const s = {
    miniOrigin: atom(null), // null, 'chip' or 'shortcut'. Never persisted.
    status: atom('idle'),
    practice: atom(null),
    note: atom(null), // 'sleepFired' until the next user action
    error: atom(null), // technical reason, shown as a tooltip only
    reciterId: atom(initReciter),
    surahNo: atom(initSurah),
    volume: atom(clampVolume(read(K.volume, 80))),
    muted: atom(read(K.muted, false) === true),
    repeat: atom(validRepeat(read(K.repeat, DEFAULT_REPEAT))),
    rate: atom(validRate(read(K.rate, DEFAULT_RATE))),
    fontScale: atom(clampFontScale(read(K.fontScale, DEFAULT_FONT_SCALE))),
    sleep: atom({ mode: 'off', deadline: 0 }), // never persisted
    sleepLeft: atom(0),
    elapsed: atom(initElapsed),
    duration: atom(0),
    pct: atom(0), // whole-second steps: changes at most once per second of playback
    detected: atom('light'),
    themePref: atom(validThemePref(read(K.theme, DEFAULT_THEME_PREF))),
    theme: atom('light'),
    surahs: atom(cached ?? parseFallback()),
    lang: atom(validLang(read(K.lang, DEFAULT_LANG))),
    surahsEn: atom(parseSurahsEn(read(K.surahsEn, null)) ?? fallbackEn()),
    range: atom(null), // memory-only pick from a feeling list (never persisted, never stores feeling id)
    timings: atom({ key: '', rows: null, state: 'idle' })
  }

  const updatePct = () => {
    const t = s.elapsed.get()
    const d = s.duration.get()
    s.pct.set(d > 0 && t >= d ? 100 : pctOf(Math.floor(t), d))
  }
  const updateTheme = () => {
    const eff = resolveTheme(s.themePref.get(), s.detected.get())
    if (eff === s.theme.get()) return
    s.theme.set(eff)
    try {
      globalThis.document?.querySelectorAll?.('.q-pop')?.forEach?.((el) => { el.dataset.qTheme = eff; el.style.colorScheme = eff })
    } catch { /* best effort */ }
  }
  s.detected.listen(updateTheme)
  s.themePref.listen(updateTheme)
  updateTheme()
  s.elapsed.listen(updatePct)
  s.duration.listen(updatePct)

  let audio = null
  let audioReciter = initReciter
  let abort = null
  let token = 0 // bumps on every start/stop so stale async results and events are ignored
  let attempt = 0
  let resumeAt = initElapsed
  let lastPosSave = -1
  let cancelWatchdog = null
  let cancelRetry = null
  let cancelBuffer = null
  let cancelVolumeSave = null
  const unlisten = []

  // Coordinate playback across desktop windows so two recitations never overlap.
  const windowId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
  let bus = null
  try {
    if (typeof globalThis.BroadcastChannel === 'function') {
      bus = new globalThis.BroadcastChannel(PLAYBACK_CHANNEL)
      bus.unref?.()
      bus.onmessage = (event) => {
        if (event.data?.type === 'play' && event.data.sender !== windowId && ACTIVE.has(s.status.get())) {
          pauseForOtherWindow()
        }
      }
    }
  } catch { bus = null }
  const announcePlay = () => { try { bus?.postMessage({ type: 'play', sender: windowId }) } catch { /* ignore */ } }

  const surah = () => s.surahs.get()[s.surahNo.get() - 1] ?? parseFallback()[s.surahNo.get() - 1]
  const surahName = (n, lang = s.lang.get()) => (lang === 'en'
    ? s.surahsEn.get()[n - 1] ?? fallbackEn()[n - 1]
    : (s.surahs.get()[n - 1] ?? parseFallback()[n - 1]).name)

  const metadata = createMetadata(s, surah, write, later)
  const { loadSurahs, loadSurahsEn, setLang, loadTimings } = metadata

  const sleepTimer = createSleepTimer(s, later, () => {
    // A load can still be waiting for its URL with no media element to pause.
    if (ACTIVE.has(s.status.get())) toggle()
    s.note.set('sleepFired')
  })
  const { setSleep } = sleepTimer

  const clearTimers = () => {
    practiceLoop.cancelCue()
    rangeQueue.cancelRangeStop()
    for (const c of [cancelWatchdog, cancelRetry, cancelBuffer]) c?.()
    cancelWatchdog = cancelRetry = cancelBuffer = null
  }

  const applyVolume = () => {
    if (!audio) return
    audio.volume = s.volume.get() / 100
    audio.muted = s.muted.get()
  }
  const applyRate = () => {
    if (!audio) return
    audio.playbackRate = s.rate.get()
  }
  const savePos = (force = false) => {
    const t = audio?.src ? (audio.currentTime || 0) : s.elapsed.get()
    if (!(t > 0) || !Number.isFinite(t)) return
    if (!force && lastPosSave >= 0 && Math.abs(t - lastPosSave) < POS_SAVE_INTERVAL_S) return
    lastPosSave = t
    // A pause from the outgoing audio can arrive during a reciter change.
    const reciter = audio?.src ? audioReciter : s.reciterId.get()
    write(K.pos, { reciter, surah: s.surahNo.get(), time: Math.round(t * 10) / 10 })
  }
  const clearPos = () => {
    lastPosSave = -1
    write(K.pos, null)
  }
  const releaseAudio = () => {
    if (!audio) return
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }

  function updateMediaSession() {
    const ms = globalThis.navigator?.mediaSession
    if (!ms) return
    try {
      const st = s.status.get()
      ms.playbackState = st === 'playing' || st === 'buffering' ? 'playing' : st === 'paused' ? 'paused' : 'none'
      if (typeof globalThis.MediaMetadata === 'function') {
        const lang = s.lang.get()
        ms.metadata = new globalThis.MediaMetadata({
          title: surahName(s.surahNo.get(), lang),
          artist: reciterName(reciterOf(s.reciterId.get()), lang, true),
          album: 'Quran'
        })
      }
    } catch { /* best effort */ }
  }

  const rangeQueue = createRangeQueue({
    s, later,
    getAudio: () => audio,
    getToken: () => token,
    setAbort: (ctl) => { abort = ctl },
    clearAbort: (ctl) => { if (abort === ctl) abort = null },
    setResumeAt: (sec) => { resumeAt = sec },
    setSurah, halt, start, load, clearTimers, setSleep, playAudio
  })

  const practiceLoop = createPracticeLoop({
    s, surah, later,
    getAudio: () => audio,
    getToken: () => token,
    playAudio, clearTimers,
    clearPick: rangeQueue.clearPick,
    seek, start, setSleep
  })
  const { doPractice, endPractice } = practiceLoop

  function getAudio() {
    if (audio) return audio
    audio = new Audio()
    audio.preload = 'none'
    applyRate()
    const on = (type, fn) => unlisten.push(listen(audio, type, fn))
    // `playing` is the only success signal: a non-audio reply never fires it.
    on('playing', () => {
      if (!audio.src || audio.paused || !ACTIVE.has(s.status.get())) return
      cancelWatchdog?.(); cancelWatchdog = null
      cancelBuffer?.(); cancelBuffer = null
      attempt = 0
      s.error.set(null)
      s.status.set('playing')
      updateMediaSession()
      practiceLoop.checkCue()
    })
    const stall = () => {
      if (s.status.get() !== 'playing' || cancelBuffer) return
      const my = token
      cancelBuffer = later(() => { cancelBuffer = null; if (my === token && s.status.get() === 'playing') s.status.set('buffering') }, BUFFER_SHOW_MS)
      armWatchdog(my)
    }
    on('waiting', stall)
    on('stalled', stall)
    on('pause', () => {
      // A late pause during replacement can still carry the outgoing position.
      if (s.status.get() === 'loading') return
      if (audio.src && !audio.ended && (audio.currentTime || 0) > 0) savePos(true)
      if (s.status.get() === 'playing' || s.status.get() === 'buffering') s.status.set('paused')
      updateMediaSession()
    })
    on('seeked', practiceLoop.checkCue)
    on('timeupdate', () => {
      if (!audio.src) return // an emptied resource must not erase the saved resume point
      s.elapsed.set(audio.currentTime || 0)
      savePos(false)
      rangeQueue.checkRange()
      practiceLoop.checkCue()
    })
    const takeDuration = () => { const d = audio.duration; if (Number.isFinite(d) && d > 0) s.duration.set(d) }
    on('durationchange', takeDuration)
    on('loadedmetadata', () => {
      takeDuration()
      applyRate()
      if (resumeAt > 0) { audio.currentTime = resumeAt; s.elapsed.set(resumeAt); resumeAt = 0 }
    })
    on('error', () => { if (audio.src) fail(token, mediaErrorText(audio.error)) })
    on('ended', onEnded)
    return audio
  }

  function armWatchdog(my) {
    cancelWatchdog?.()
    cancelWatchdog = later(() => fail(my, 'no playing event within 15 s'), WATCHDOG_MS)
  }

  function fail(my, reason) {
    if (my !== token) return
    const st = s.status.get()
    if (st === 'error' || st === 'idle' || st === 'ended') return
    // Invalidate the rejected play promise and fetch before aborting this attempt.
    // Otherwise an abort after the watchdog can consume the retry by itself.
    const nextAttempt = ++token
    clearTimers()
    abort?.abort(); abort = null
    const at = s.elapsed.get()
    releaseAudio()
    if (st === 'paused') return // wait for an explicit resume before reloading
    s.error.set(reason)
    if (attempt >= MAX_RETRIES) endPractice()
    if (attempt < MAX_RETRIES) {
      attempt += 1
      resumeAt = at
      s.status.set('loading')
      cancelRetry = later(() => { cancelRetry = null; void load(nextAttempt) }, RETRY_DELAY_MS)
    } else {
      s.status.set('error')
      updateMediaSession()
    }
  }

  async function load(my) {
    if (my !== token) return
    s.status.set('loading')
    armWatchdog(my)
    abort = new AbortController()
    let rawUrl
    try {
      const body = await getJson(surahRequest(s.reciterId.get(), s.surahNo.get()), abort.signal, 0)
      rawUrl = body?.data?.files?.original?.url
    } catch (err) {
      return fail(my, `API: ${err?.message ?? err}`)
    }
    if (my !== token) return
    // Only a validated https URL without embedded credentials is ever played.
    const url = httpsUrl(rawUrl)
    if (!url) return fail(my, 'invalid audio URL from API')
    const el = getAudio()
    applyVolume()
    audioReciter = s.reciterId.get()
    lastPosSave = -1
    el.src = url // server*.mp3quran.net 301-redirects to the mp3quran CDN host; the media element follows it
    await playAudio()
  }

  // All play attempts, including a replay after Chromium's natural pause,
  // must wait for "playing" and coordinate with the other desktop windows.
  async function playAudio() {
    const my = token
    s.status.set('loading')
    if (!cancelWatchdog) armWatchdog(my)
    announcePlay()
    try {
      await audio.play()
    } catch (err) {
      fail(my, `${err?.name ?? 'Error'}: ${err?.message ?? ''}`.trim())
    }
  }

  // Hard stop of the current audio; `status` is the state to land in.
  function halt(status) {
    endPractice()
    token += 1
    clearTimers()
    abort?.abort(); abort = null
    releaseAudio()
    attempt = 0
    s.status.set(status)
    updateMediaSession()
  }

  // keepPick: stay in the feeling list (retry/resume of the same pick); any other start leaves it.
  function start(n, from = 0, keepPick = false) {
    halt('loading')
    if (!keepPick) rangeQueue.clearPick()
    s.note.set(null)
    s.error.set(null)
    setSurah(n)
    s.elapsed.set(from)
    s.duration.set(0)
    resumeAt = from
    void load(token)
  }

  function setSurah(n) {
    const v = clampSurah(n)
    s.surahNo.set(v)
    write(K.surah, v)
  }

  // Select a surah: keeps playing when something is playing, otherwise only shows it (no auto-play).
  function select(n) {
    if (ACTIVE.has(s.status.get())) return start(n)
    halt('idle')
    rangeQueue.clearPick()
    s.note.set(null)
    setSurah(n)
    const saved = readPos(read(K.pos, null), s.reciterId.get())
    const t = saved && saved.surah === clampSurah(n) && saved.time > 0 ? saved.time : 0
    s.elapsed.set(t)
    resumeAt = t
    s.duration.set(0)
  }

  function onEnded() {
    if (!audio?.ended) return
    if (s.practice.get()) return practiceLoop.advanceCue(s.practice.get(), true)
    if (rangeQueue.hasActivePick()) return rangeQueue.pickEnd()
    clearPos()
    const sleepEnd = s.sleep.get().mode === 'end'
    const next = afterEnded({ surahNo: s.surahNo.get(), repeat: s.repeat.get(), sleepEnd })
    if (sleepEnd) { setSleep('off'); s.note.set('sleepFired') }
    if (next.action === 'replay') {
      audio.currentTime = 0
      s.elapsed.set(0)
      void playAudio()
      return
    }
    if (next.action === 'go') return start(next.surahNo)
    clearTimers()
    s.status.set('ended')
    updateMediaSession()
  }

  function pauseForOtherWindow() {
    const st = s.status.get()
    if (st === 'playing' || st === 'buffering') {
      clearTimers()
      s.status.set('paused')
      audio?.pause()
      return
    }
    if (st === 'loading') {
      const at = s.elapsed.get()
      const practice = s.practice.get()
      halt('paused')
      s.elapsed.set(at)
      s.practice.set(practice)
    }
  }

  function toggle() {
    const st = s.status.get()
    s.note.set(null)
    if (st === 'error') return retry()
    if ((st === 'idle' || st === 'ended') && s.range.get()) return void rangeQueue.playPick(s.range.get())
    if (st === 'idle' || st === 'ended') return start(s.surahNo.get(), st === 'ended' ? 0 : s.elapsed.get())
    if (st === 'playing' || st === 'buffering') { clearTimers(); s.status.set('paused'); audio?.pause(); return }
    if (st === 'loading') {
      const at = s.elapsed.get()
      const practice = s.practice.get()
      halt('paused')
      s.elapsed.set(at)
      s.practice.set(practice)
      return
    }
    if (st === 'paused') {
      if ((!audio || !audio.src) && s.range.get()) return void rangeQueue.resumePick(s.elapsed.get())
      if (!audio || !audio.src) {
        const practice = s.practice.get()
        start(s.surahNo.get(), s.elapsed.get())
        s.practice.set(practice)
        return
      }
      void playAudio()
    }
  }

  function retry() {
    if (s.range.get()) return void rangeQueue.resumePick(s.elapsed.get())
    start(s.surahNo.get(), s.elapsed.get())
  }

  function prev() {
    if (s.practice.get()) return seek(s.practice.get().startMs / 1000, true)
    const r = s.range.get()
    if (rangeQueue.timed(r)) return seek(r.startMs / 1000, true)
    const p = prevAction(s.elapsed.get(), s.surahNo.get())
    if (p.action === 'restart') return seek(0, true)
    if (p.action === 'go') return select(p.surahNo)
  }
  function next() {
    if (s.surahNo.get() < SURAH_COUNT) select(s.surahNo.get() + 1)
  }

  function seek(sec, force = false) {
    const d = s.duration.get()
    if (!audio || !(d > 0)) {
      if (force) s.elapsed.set(0)
      return
    }
    const t = Math.max(0, Math.min(d, Number(sec) || 0))
    const practice = s.practice.get()
    if (practice && (t * 1000 < practice.startMs - 1 || t * 1000 >= practice.endMs)) endPractice()
    const r = s.range.get()
    if (rangeQueue.timed(r) && (t * 1000 < r.startMs - 1000 || t * 1000 > r.endMs)) rangeQueue.clearPick()
    rangeQueue.cancelRangeStop()
    if (s.status.get() === 'ended' && t < d) s.status.set('paused')
    audio.currentTime = t
    s.elapsed.set(t)
  }

  function setVolume(v) {
    const n = clampVolume(v)
    s.volume.set(n)
    if (n > 0 && s.muted.get()) { s.muted.set(false); write(K.muted, false) }
    applyVolume()
    cancelVolumeSave?.()
    cancelVolumeSave = later(() => { cancelVolumeSave = null; write(K.volume, n) }, VOLUME_SAVE_MS)
  }
  function toggleMute() {
    if (s.volume.get() === 0) { setVolume(35); return }
    const m = !s.muted.get()
    s.muted.set(m)
    write(K.muted, m)
    applyVolume()
  }

  function setReciter(id) {
    const v = validReciter(id)
    if (v === s.reciterId.get()) return
    // Bind legacy positions before the stored reciter changes, even when idle.
    const pos = read(K.pos, null)
    const legacy = pos?.reciter === undefined && readPos(pos)
    if (legacy) write(K.pos, { ...legacy, reciter: s.reciterId.get() })
    const wasActive = ACTIVE.has(s.status.get())
    s.reciterId.set(v)
    write(K.reciter, v)
    const r = s.range.get()
    if (wasActive && r) return void rangeQueue.playPick(r)
    if (wasActive) return start(s.surahNo.get(), 0)
    halt('idle')
    if (r) s.range.set(cleanPick(r))
    s.elapsed.set(0)
    s.duration.set(0)
  }

  function setRepeat(m) {
    endPractice()
    const v = validRepeat(m)
    s.repeat.set(v)
    write(K.repeat, v)
  }
  function setRate(v) {
    const r = validRate(v)
    s.rate.set(r)
    write(K.rate, r)
    applyRate()
    return r
  }
  function stepRateBy(dir) {
    return setRate(stepRate(s.rate.get(), dir))
  }
  function setFontScale(v) {
    const f = clampFontScale(v)
    s.fontScale.set(f)
    write(K.fontScale, f)
    return f
  }
  function setThemePref(p) {
    const v = validThemePref(p)
    if (v === s.themePref.get()) return
    s.themePref.set(v)
    write(K.theme, v)
  }

  function playFrom(ms) {
    endPractice()
    const sec = Math.max(0, Number(ms) || 0) / 1000
    const st = s.status.get()
    s.note.set(null)
    if (audio && audio.src && s.duration.get() > 0 && st !== 'ended' && st !== 'error' && st !== 'idle') {
      if (s.range.get()) rangeQueue.clearPick()
      seek(sec)
      if (st === 'paused') toggle()
      return
    }
    start(s.surahNo.get(), sec)
  }

  // Open an external HTTPS link via Hermes host os bridge when present.
  function openExternal(rawUrl) {
    const safe = httpsUrl(rawUrl)
    if (!safe || typeof ctx.os?.openExternal !== 'function') return false
    void ctx.os.openExternal(safe)
    return true
  }

  const ms = globalThis.navigator?.mediaSession
  if (ms && typeof ms.setActionHandler === 'function') {
    const actions = [
      ['play', () => { if (!ACTIVE.has(s.status.get())) toggle() }],
      ['pause', () => { if (ACTIVE.has(s.status.get())) toggle() }],
      ['previoustrack', prev],
      ['nexttrack', next]
    ]
    for (const [name, fn] of actions) {
      try { ms.setActionHandler(name, fn) } catch { /* unsupported action */ }
    }
    unlisten.push(() => {
      for (const [name] of actions) { try { ms.setActionHandler(name, null) } catch { /* ignore */ } }
    })
  }

  if (typeof globalThis.addEventListener === 'function') {
    const onLeave = () => { if (s.status.get() === 'playing' || s.status.get() === 'paused' || s.status.get() === 'buffering') savePos(true) }
    unlisten.push(listen(globalThis, 'pagehide', onLeave))
    unlisten.push(listen(globalThis, 'beforeunload', onLeave))
  }

  function dispose() {
    metadata.dispose()
    if (s.status.get() === 'playing' || s.status.get() === 'paused' || s.status.get() === 'buffering') savePos(true)
    halt('idle')
    rangeQueue.clearPick()
    sleepTimer.dispose()
    cancelVolumeSave?.()
    try { bus?.close() } catch { /* ignore */ }
    bus = null
    for (const off of unlisten.splice(0)) typeof off === 'function' && off()
    audio = null
  }

  const writeBook = (open, surah, ayah) => {
    const out = { v: 1, open: !!open }
    if (Number.isInteger(surah) && surah >= 1 && surah <= SURAH_COUNT) out.surah = surah
    if (Number.isInteger(ayah) && ayah >= 1) out.ayah = ayah
    write(K.book, out)
  }

  return {
    s, surah, toggle, start, select, prev, next, seek, setVolume, toggleMute, setReciter, setRepeat,
    setSleep, setRate, stepRate: stepRateBy, setFontScale, doPractice, endPractice,
    retry, loadSurahs, loadSurahsEn, setLang, setThemePref, surahName, dispose,
    playPick: rangeQueue.playPick, loadTimings, playFrom, openExternal,
    readBook: () => readBook(read(K.book, null)), writeBook, audio: () => audio
  }
}
