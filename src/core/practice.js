import { rangeWindow } from './ranges.js'

function practiceWindow(rows, first, last) {
  const w = rangeWindow({ data: { ayahs: rows } }, first, last)
  if (!w) return null
  // Retain a little of the original breath and tail, never cross another verse.
  const before = Math.max(0, ...rows.filter((r) => r[0] < first).map((r) => r[2]))
  const after = Math.min(Infinity, ...rows.filter((r) => r[0] > last).map((r) => r[1]))
  const lead = Math.min(180, Math.floor(Math.max(0, w.startMs - before) * 0.46))
  const tail = Number.isFinite(after) ? Math.min(170, Math.floor(Math.max(0, after - w.endMs) * 0.46)) : 0
  return { startMs: w.startMs - lead, endMs: w.endMs + tail }
}

function validVerseMap(rows, total) {
  if (!rows || !Array.isArray(rows) || !total) return false
  const set = new Set()
  let prior = -1
  let previous = 0
  let tail = 0
  for (const [no, l, r] of rows) {
    if (no < 1) continue
    if (!Number.isInteger(no) || no > total || !Number.isFinite(l) || !Number.isFinite(r) || l < 0 || l < prior || r - l < 80) return false
    if (no < previous || (no !== previous && l < tail)) return false
    previous = no
    prior = l
    tail = Math.max(tail, r)
    set.add(no)
  }
  return set.size === total
}

function practicePoints(rows, first, last, length) {
  if (!rows?.length) return null
  const win = practiceWindow(rows, first, last)
  if (!win) return null
  const end = Math.max(length * 1000 || 0, rows.at(-1)[2], 1)
  const ratio = (ms) => Math.max(0, Math.min(1, ms / end))
  return [ratio(win.startMs), ratio(win.endMs)]
}

// Verse memorization loop scoped to the current recording. Never mutates repeat preference.
function createPracticeLoop(deps) {
  const { s, surah, later, getAudio, getToken, armWatchdog, clearTimers, clearPick, seek, start, setSleep, fail } = deps
  let stopCue = null

  function cancelCue() {
    stopCue?.()
    stopCue = null
  }

  function endPractice() {
    cancelCue()
    s.practice.set(null)
  }

  function doPractice(first, last, rounds) {
    const id = s.reciterId.get() + '|' + s.surahNo.get()
    const data = s.timings.get()
    const rows = data.key === id && data.state === 'ok' ? data.rows : null
    if (!rows || !Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last > surah().ayahs || ![2, 3, 5, 0].includes(rounds)) return false
    const win = practiceWindow(rows, first, last)
    if (!win || !validVerseMap(rows, surah().ayahs)) return false
    if (s.duration.get() > 0 && win.startMs >= s.duration.get() * 1000) return false
    const x = { ...win, first, last, rounds, pass: 1, id }
    endPractice()
    clearPick()
    s.note.set(null)
    const at = x.startMs / 1000
    const audio = getAudio()
    if (audio?.src && s.duration.get() > 0 && s.status.get() !== 'error' && s.status.get() !== 'loading' && at < s.duration.get()) {
      seek(at)
      s.practice.set(x)
      if (audio.paused || s.status.get() !== 'playing') {
        const my = getToken()
        s.status.set('loading')
        armWatchdog(my)
        void audio.play().catch((err) => fail(my, err?.name || 'play'))
      } else {
        checkCue()
      }
    } else {
      start(s.surahNo.get(), at)
      s.practice.set(x)
    }
    return true
  }

  function checkCue() {
    cancelCue()
    const x = s.practice.get()
    const audio = getAudio()
    if (!x || !audio || audio.paused || audio.seeking || s.status.get() !== 'playing') return
    if (Number.isFinite(audio.duration) && audio.duration > 0 && x.last === surah().ayahs && Math.abs(audio.duration * 1000 - x.endMs) < 90) return
    const left = x.endMs - audio.currentTime * 1000
    if (left <= 4) { advanceCue(x, false); return }
    const my = getToken()
    const rate = Math.max(0.25, audio.playbackRate || 1)
    stopCue = later(() => {
      stopCue = null
      if (my === getToken() && x === s.practice.get()) checkCue()
    }, Math.max(8, Math.min(700, left / rate)))
  }

  function advanceCue(x, ended) {
    if (x !== s.practice.get()) return
    cancelCue()
    const audio = getAudio()
    const sleepEnd = s.sleep.get().mode === 'end'
    if ((x.rounds > 0 && x.pass >= x.rounds) || sleepEnd) {
      endPractice()
      if (sleepEnd) { setSleep('off'); s.note.set('sleepFired') }
      clearTimers()
      if (ended || audio?.ended) {
        s.status.set('ended')
        s.elapsed.set(s.duration.get())
      } else {
        s.status.set('paused')
        audio?.pause()
        s.elapsed.set(audio?.currentTime || 0)
      }
      return
    }
    s.practice.set({ ...x, pass: x.pass + 1 })
    if (!audio) return
    audio.currentTime = x.startMs / 1000
    s.elapsed.set(audio.currentTime)
    if (ended || audio.paused) {
      const my = getToken()
      s.status.set('loading')
      armWatchdog(my)
      void audio.play().catch((err) => fail(my, err?.name || 'play'))
    }
  }

  return { doPractice, endPractice, checkCue, advanceCue, cancelCue }
}

export { practiceWindow, validVerseMap, practicePoints, createPracticeLoop }
