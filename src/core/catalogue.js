import { surahsRequest, SURAH_COUNT } from './config.js'
import { FALLBACK_SURAHS, AR, FALLBACK_SURAHS_EN } from '../data/locales.js'

export const repeatLabel = (m, t = AR) => ({ off: t.repeatOff, one: t.repeatOne, next: t.repeatNext })[m]
const sleepLabel = (m, t = AR) => (m === 'off' ? t.sleepOff : m === 'end' ? t.sleepEnd : `${m} ${t.minutes}`)

// ---------------------------------------------------------------------------------------------
// Pure core (tested in tests/core.test.mjs)
// ---------------------------------------------------------------------------------------------
export function parseFallback(text = FALLBACK_SURAHS) {
  return text.split('|').map((row, i) => {
    const [name, ayahs, kind] = row.split(':')
    return { n: i + 1, name, ayahs: Number(ayahs), makki: kind === 'k' }
  })
}

// GET /v4/surahs -> [{ n, name, ayahs, makki }] or null when the body is not a complete 114 list.
export function parseSurahs(body) {
  const rows = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : null
  if (!rows || rows.length !== SURAH_COUNT) return null
  const out = rows.map((r) => ({
    n: Number(r.number ?? r.n),
    name: typeof r.name === 'string' ? r.name.trim() : '',
    ayahs: Number(r.ayah_count ?? r.ayahs),
    makki: r.revelation ? r.revelation === 'makki' : r.makki === true
  }))
  // v0.4: Arabic list only. A Latin name means the server answered in English (or a stale v0.3 cache): reject it.
  const ok = out.every((s, i) => s.n === i + 1 && s.name && !/[A-Za-z]/.test(s.name) && Number.isInteger(s.ayahs) && s.ayahs > 0)
  return ok ? out : null
}

const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g
export function normalizeAr(text) {
  let s = String(text ?? '')
    .replace(TASHKEEL, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, ' ')
    .trim()
  s = s.replace(/^سوره\s*/, '')
  s = s.replace(/^ال\s*/, '')
  return s.trim()
}

// Numeric query: exact number first, then numbers that start with it (ascending).
// Text query: substring on the normalised name, mushaf order. v0.4: `enNames` (114 strings) also match,
// case- and punctuation-free («al baqarah», «baqara», «ta-ha»).
export const normalizeEn = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '')
export function searchSurahs(surahs, query, enNames = null) {
  const q = normalizeAr(query)
  if (!q) return surahs
  if (/^\d+$/.test(q)) {
    const exact = surahs.filter((s) => String(s.n) === q)
    const starts = surahs.filter((s) => String(s.n) !== q && String(s.n).startsWith(q))
    return [...exact, ...starts]
  }
  const qe = normalizeEn(query)
  const qe2 = qe.replace(/^(surah|sura)/, '')
  return surahs.filter((s) => normalizeAr(s.name).includes(q) ||
    (!!enNames && !!qe2 && normalizeEn(enNames[s.n - 1]).includes(qe2)))
}

// ---- v0.4 EN surah names --------------------------------------------------------------------
// Same catalogue route with ?locale=en (live 200, 9 Dec 2026); the recitation and timing routes stay bare (400).
export const SURAHS_EN_REQUEST = surahsRequest('en')
export const cleanEnName = (name) => String(name ?? '').replace(/\u00AD/g, '-').replace(/\s+/g, ' ').trim()
export const fallbackEn = () => FALLBACK_SURAHS_EN.split('|')
// GET /v4/surahs?locale=en -> 114 names in mushaf order, or null.
export function parseSurahsEn(body) {
  const rows = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : null
  if (!rows || rows.length !== SURAH_COUNT) return null
  const out = rows.map((r, i) => (Number(r?.number ?? i + 1) === i + 1 ? cleanEnName(typeof r === 'string' ? r : r?.name) : ''))
  return out.every((x) => x && /[a-z]/i.test(x)) ? out : null
}

export { sleepLabel }
