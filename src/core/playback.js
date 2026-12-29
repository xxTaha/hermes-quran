import { PREV_RESTART_S, SURAH_COUNT, RECITERS, DEFAULT_RECITER, REPEAT_MODES, DEFAULT_REPEAT } from './config.js'
import { AR } from '../data/locales.js'

// Strict HTTPS URL validation (no embedded credentials, valid URL syntax).
export function httpsUrl(value) {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

function mediaErrorText(error) {
  const codes = { 1: 'MEDIA_ERR_ABORTED', 2: 'MEDIA_ERR_NETWORK', 3: 'MEDIA_ERR_DECODE', 4: 'MEDIA_ERR_SRC_NOT_SUPPORTED' }
  if (!error) return 'media error'
  return `${codes[error.code] ?? `code ${error.code}`}${error.message ? `: ${error.message}` : ''}`
}

export const clampVolume = (v) => {
  const n = Number(v)
  if (!Number.isFinite(n)) return 80
  return Math.max(0, Math.min(100, Math.round(n)))
}
export const clampSurah = (n) => {
  const v = Number(n)
  return Number.isInteger(v) && v >= 1 && v <= SURAH_COUNT ? v : 1
}
export const validReciter = (id) => (RECITERS.some((r) => r.id === id) ? id : DEFAULT_RECITER)
export const validRepeat = (m) => (REPEAT_MODES.includes(m) ? m : DEFAULT_REPEAT)
export const reciterOf = (id) => RECITERS.find((r) => r.id === id) ?? RECITERS.find((r) => r.id === DEFAULT_RECITER)

// Western digits everywhere. m:ss, h:mm:ss from one hour; unknown -> --:--.
export function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '--:--'
  const t = Math.floor(sec)
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const s = String(t % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

export const ayahWord = (count, t = AR) => (count >= 3 && count <= 10 ? t.ayahFew : t.ayahMany)
export const metaLine = (s, t = AR) => `${s.makki ? t.meccan : t.medinan} · ${s.ayahs} ${ayahWord(s.ayahs, t)}`

// Previous: past 3 s -> restart this surah; else the previous surah; nothing before surah 1.
export function prevAction(elapsed, surahNo) {
  if (elapsed > PREV_RESTART_S) return { action: 'restart' }
  if (surahNo > 1) return { action: 'go', surahNo: surahNo - 1 }
  return { action: 'none' }
}

// What happens when a surah ends. Sleep "end of surah" overrides repeat once. 114 + continue stops (no wrap).
export function afterEnded({ surahNo, repeat, sleepEnd }) {
  if (sleepEnd) return { action: 'stop', reason: 'sleep' }
  if (repeat === 'one') return { action: 'replay' }
  if (repeat === 'next' && surahNo < SURAH_COUNT) return { action: 'go', surahNo: surahNo + 1 }
  return { action: 'stop', reason: repeat === 'next' ? 'last' : 'off' }
}

export function truncate(text, max = 16) {
  const chars = Array.from(String(text ?? ''))
  return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : chars.join('')
}

// Status-bar chip label: «Quran · {surah}» only while sound is (about to be) heard.
export function chipLabel(status, surahName) {
  return status === 'playing' || status === 'buffering' ? `${AR.chip} · ${truncate(surahName, 16)}` : AR.chip
}

// A ranged pick that ended says «انتهى المقطع», not «انتهت السورة».
export function statusText(status, note, t = AR, range = null) {
  if (note === 'sleepFired' && (status === 'paused' || status === 'ended')) return t.sleepFired
  if (status === 'ended' && range && !range.whole && !range.fallback) return t.rangeEnded
  return t[status] ?? t.idle
}

// Progress for the ring and the seek fill: 0..100, 0 while the duration is unknown.
export function pctOf(elapsed, duration) {
  if (!(Number.isFinite(duration) && duration > 0) || !Number.isFinite(elapsed)) return 0
  return Math.round(Math.max(0, Math.min(100, (100 * elapsed) / duration)) * 10) / 10
}

// Theme from the host text colour: light text means a dark host. Unknown -> light.
export function parseRgb(color) {
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(String(color ?? ''))
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])]
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(color ?? '').trim())
  if (!hex) return null
  const x = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1]
  return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16))
}
export function relativeLuminance([r, g, b]) {
  const lin = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}
export function themeFromColor(color) {
  const rgb = parseRgb(color)
  if (!rgb) return 'light'
  return relativeLuminance(rgb) > 0.5 ? 'dark' : 'light'
}

export { mediaErrorText }
