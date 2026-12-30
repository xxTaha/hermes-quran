import { SURAH_COUNT } from './config.js'

// Persisted preference validators, defaults, and storage keys.
export const LANGS = ['ar', 'en']
export const DEFAULT_LANG = 'ar'
export const validLang = (l) => (LANGS.includes(l) ? l : DEFAULT_LANG)

export const THEME_PREFS = ['auto', 'light', 'dark']
export const DEFAULT_THEME_PREF = 'auto'
export const validThemePref = (p) => (THEME_PREFS.includes(p) ? p : DEFAULT_THEME_PREF)
export const resolveTheme = (pref, detected) => {
  const p = validThemePref(pref)
  return p === 'auto' ? (detected === 'dark' ? 'dark' : 'light') : p
}
export function themeKey(key, current, lang = DEFAULT_LANG) {
  const i = THEME_PREFS.indexOf(validThemePref(current))
  const n = THEME_PREFS.length
  const rtl = validLang(lang) === 'ar'
  const step = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowDown: 1, ArrowUp: -1 }[key]
  if (step) return THEME_PREFS[(i + step + n) % n]
  if (key === 'Home') return THEME_PREFS[0]
  if (key === 'End') return THEME_PREFS[n - 1]
  return null
}

export const POS_SAVE_INTERVAL_S = 5
export const readPos = (v, reciter) => {
  if (!v || typeof v !== 'object') return null
  if (reciter !== undefined && v.reciter !== undefined && v.reciter !== reciter) return null
  const surah = v.surah
  const time = v.time
  if (!Number.isInteger(surah) || surah < 1 || surah > SURAH_COUNT) return null
  if (typeof time !== 'number' || !Number.isFinite(time) || time < 0) return null
  return { surah, time: Math.round(time * 10) / 10 }
}

export const FONT_SCALE_MIN = 0.85
export const FONT_SCALE_MAX = 1.35
export const FONT_SCALE_STEP = 0.1
export const DEFAULT_FONT_SCALE = 1
export const clampFontScale = (v) => (typeof v === 'number' && Number.isFinite(v)
  ? Math.max(FONT_SCALE_MIN, Math.min(FONT_SCALE_MAX, Math.round(v * 100) / 100))
  : DEFAULT_FONT_SCALE)

// Storage keys (ctx.storage is plugin-scoped; `local.` prefix as in the built-in Radio).
// Positions saved before 1.0.1 contain only surah and time, without the reciter.
export const K = {
  reciter: 'local.reciter', surah: 'local.surah', volume: 'local.volume', muted: 'local.muted',
  repeat: 'local.repeat', surahs: 'local.surahs', lang: 'local.lang', surahsEn: 'local.surahsEn',
  theme: 'local.theme', book: 'local.book', rate: 'local.rate', pos: 'local.pos', fontScale: 'local.fontScale'
}
