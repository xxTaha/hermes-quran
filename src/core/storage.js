import { SURAH_COUNT } from './config.js'

export const POS_SAVE_INTERVAL_S = 5
export const readPos = (v, reciter) => {
  if (!v || typeof v !== 'object') return null
  if (reciter !== undefined && v.reciter !== undefined && v.reciter !== reciter) return null
  const surah = v.surah, time = v.time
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
// v0.4: `lang` (ar|en) and the EN surah-name cache join the same prefix.
// Positions saved before 1.0.1 contain only surah and time, without the reciter.
export const K = { reciter: 'local.reciter', surah: 'local.surah', volume: 'local.volume', muted: 'local.muted', repeat: 'local.repeat', surahs: 'local.surahs', lang: 'local.lang', surahsEn: 'local.surahsEn', theme: 'local.theme', book: 'local.book', rate: 'local.rate', pos: 'local.pos', fontScale: 'local.fontScale' }
