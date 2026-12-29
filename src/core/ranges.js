import { AR, FEELINGS_EN, BASIS_LABEL_EN } from '../data/locales.js'
import { BASIS_LABEL, PICKS } from 'quran:feelings'
import { timingsRequest, TIMINGS_TIMEOUT_MS } from './config.js'
import { clampSurah, fmtTime } from './playback.js'
import { getJson } from './metadata.js'

// ---- Ayah ranges ---------------------------------------------------------------------------
// A pick as the player keeps it: surah + range only (never the feeling: privacy).
export function cleanPick(p) {
  const surah = clampSurah(p?.surah)
  if (p?.whole) return { surah, whole: true }
  const from = Number(p?.ayahFrom)
  const to = Number(p?.ayahTo)
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from) return { surah, whole: true }
  return { surah, whole: false, ayahFrom: from, ayahTo: to }
}
export const samePick = (a, b) => !!a && !!b && a.surah === b.surah && !!a.whole === !!b.whole &&
  (a.whole || (a.ayahFrom === b.ayahFrom && a.ayahTo === b.ayahTo))

// Timings body -> { startMs, endMs } of ayahFrom..ayahTo, or null (fallback to the whole surah).
// An ayah recited twice has two entries: start = its earliest start, end = the latest end of ayahTo.
export function rangeWindow(body, from, to) {
  const d = body?.data
  if (!d || d.complete === false || !Array.isArray(d.ayahs)) return null
  const rows = d.ayahs.filter((x) => Array.isArray(x) && x.length >= 3 && x.slice(0, 3).every(Number.isFinite))
  const starts = rows.filter((x) => x[0] === from).map((x) => x[1])
  const ends = rows.filter((x) => x[0] === to).map((x) => x[2])
  if (!starts.length || !ends.length) return null
  const startMs = Math.min(...starts)
  const endMs = Math.max(...ends)
  return startMs >= 0 && endMs > startMs ? { startMs, endMs } : null
}

// timeupdate fires about 4x a second: stop at the end, or arm a short timer when the end is near.
export const RANGE_EPS_MS = 40
export const RANGE_ARM_MS = 400
export function rangeStep(currentMs, endMs) {
  const left = endMs - currentMs
  if (left <= RANGE_EPS_MS) return { action: 'stop' }
  if (left <= RANGE_ARM_MS) return { action: 'arm', delay: Math.ceil(left) }
  return { action: 'none' }
}

// End of a pick (range end, or whole-surah end while a feeling list is queued). Same rules as afterEnded.
export function afterPickEnd({ repeat, sleepEnd, hasNext }) {
  if (sleepEnd) return { action: 'stop', reason: 'sleep' }
  if (repeat === 'one') return { action: 'replay' }
  if (repeat === 'next' && hasNext) return { action: 'next' }
  return { action: 'stop', reason: repeat === 'next' ? 'last' : 'off' }
}

export const rangeLabel = (p, t = AR) => (p.whole ? t.whole
  : p.ayahFrom === p.ayahTo ? `${t.ayahWordOne} ${p.ayahFrom}` : `${t.ayahsWord} ${p.ayahFrom}–${p.ayahTo}`)
export const basisLabel = (list, lang = 'ar') => (Array.isArray(list) ? list : [])
  .map((b) => (lang === 'en' ? BASIS_LABEL_EN : BASIS_LABEL)[b] ?? b).join(' · ')
export const feelingText = (f, lang = 'ar') => (lang === 'en' ? FEELINGS_EN[f.id] ?? { name: f.name, sub: '' } : { name: f.name, sub: f.line2.text })
export const picksOf = (id) => PICKS.filter((p) => p.feeling === id)

// Sleep countdown text: mm:ss, seconds only under one minute.
export function sleepCountdown(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return s < 60 ? String(s) : fmtTime(s)
}

const isTimedRange = (r) => !!r && !r.whole && !r.fallback && r.endMs > 0

// Memory-only feeling-list queue + timed range playback controller.
function createRangeQueue(deps) {
  const { s, later, getAudio, getToken, setAbort, clearAbort, setResumeAt, setSurah, halt, start, load, clearTimers, setSleep, fail } = deps
  let queue = []
  let queueAt = -1
  let cancelStop = null

  function cancelRangeStop() {
    cancelStop?.()
    cancelStop = null
  }

  function clearPick() {
    cancelRangeStop()
    queue = []
    queueAt = -1
    s.range.set(null)
  }

  function playPick(pick, list) {
    const p = cleanPick(pick)
    if (Array.isArray(list)) queue = list.map(cleanPick)
    queueAt = queue.findIndex((q) => samePick(q, p))
    if (queueAt < 0) { queue = [p]; queueAt = 0 }
    return playAt(queueAt)
  }

  async function playAt(i) {
    const p = queue[i]
    queueAt = i
    if (p.whole) { start(p.surah, 0, true); s.range.set({ ...p }); return }
    halt('loading')
    s.note.set(null)
    s.error.set(null)
    setSurah(p.surah)
    s.range.set({ ...p, fallback: false, startMs: 0, endMs: 0 })
    s.elapsed.set(0)
    s.duration.set(0)
    setResumeAt(0)
    const my = getToken()
    const ctl = new AbortController()
    setAbort(ctl)
    const cancelT = later(() => ctl.abort(), TIMINGS_TIMEOUT_MS)
    let win = null
    try {
      win = rangeWindow(await getJson(timingsRequest(s.reciterId.get(), p.surah, p.ayahFrom, p.ayahTo), ctl.signal, 0), p.ayahFrom, p.ayahTo)
    } catch { win = null } // 404 (no timings for this reciter), network, timeout: whole surah instead
    cancelT()
    if (my !== getToken()) return
    clearAbort(ctl)
    s.range.set(win ? { ...p, ...win, fallback: false } : { ...p, fallback: true })
    const startSec = win ? win.startMs / 1000 : 0
    setResumeAt(startSec)
    s.elapsed.set(startSec)
    await load(my)
  }

  function checkRange() {
    const audio = getAudio()
    const r = s.range.get()
    if (!isTimedRange(r) || !audio || s.status.get() !== 'playing') return
    const st = rangeStep((audio.currentTime || 0) * 1000, r.endMs)
    if (st.action === 'stop') return pickEnd()
    if (st.action === 'arm' && !cancelStop) {
      const my = getToken()
      const rate = Math.max(0.25, audio.playbackRate || 1)
      const waitMs = Math.max(8, Math.ceil(st.delay / rate))
      cancelStop = later(() => { cancelStop = null; if (my === getToken() && s.status.get() === 'playing') pickEnd() }, waitMs)
    }
  }

  function pickEnd() {
    cancelRangeStop()
    const audio = getAudio()
    const r = s.range.get()
    const sleepEnd = s.sleep.get().mode === 'end'
    const nxt = afterPickEnd({ repeat: s.repeat.get(), sleepEnd, hasNext: queueAt >= 0 && queueAt + 1 < queue.length })
    if (sleepEnd) { setSleep('off'); s.note.set('sleepFired') }
    if (nxt.action === 'replay' && audio) {
      const at = isTimedRange(r) ? r.startMs / 1000 : 0
      audio.currentTime = at
      s.elapsed.set(at)
      if (audio.paused) { const my = getToken(); void audio.play().catch((err) => fail(my, `${err?.name ?? 'Error'}`)) }
      return
    }
    if (nxt.action === 'next') return void playAt(queueAt + 1)
    clearTimers()
    s.status.set('ended')
    audio?.pause()
  }

  function resumePick(at) {
    const r = s.range.get()
    if (isTimedRange(r) && at > 0) return start(r.surah, at, true)
    return playPick(r)
  }

  return {
    timed: isTimedRange,
    hasActivePick: () => queueAt >= 0 && !!s.range.get(),
    playPick, checkRange, pickEnd, resumePick, clearPick, cancelRangeStop
  }
}

export { isTimedRange, createRangeQueue }
