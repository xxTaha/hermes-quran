// ---------------------------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------------------------
export const ID = 'quran' // stable across manual and Git installs, even when the folder names differ
export const PAGE_PATH = '/quran'
const API = 'https://api.mp3quran.net/v4'
// Exact request strings, checked live 9 Dec 2026 (curl).
// v0.4 fix: a bare `/v4/surahs` follows the Accept-Language header, and Electron sends
// `en`, so Arabic mode got «Al-Asr». The catalogue route therefore ALWAYS carries an explicit ?locale=ar|en
// (both live 200, whatever the header). The recitation and ayah-timings routes still reject `locale` (400
// unknown_parameter), so they stay without a query string (timings: only ?ayah=).
export const surahsRequest = (lang) => `${API}/surahs?locale=${lang === 'en' ? 'en' : 'ar'}`
export const SURAHS_REQUEST = surahsRequest('ar')
export const surahRequest = (reciterId, n) => `${API}/recitations/${reciterId}/surahs/${n}`
// Ayah timings, windowed server-side: data.ayahs = [[ayah, startMs, endMs], ...]; ayah 0 = basmalah, -1 = isti'adhah.
// Checked live 9 Dec 2026: `&locale=ar` -> 400 unknown_parameter, so only `ayah` is sent; no timings -> 404.
export const timingsRequest = (reciterId, n, from, to) => `${API}/recitations/${reciterId}/surahs/${n}/ayah-timings?ayah=${from}-${to}`

const WATCHDOG_MS = 15000 // no `playing` within 15 s = failure (same budget as the built-in Radio)
const RETRY_DELAY_MS = 2000
const MAX_RETRIES = 1 // one retry per failure, then the error state: never an endless loop
const BUFFER_SHOW_MS = 400
const PREV_RESTART_S = 3
const VOLUME_SAVE_MS = 300
const SURAH_COUNT = 114
const TIMINGS_TIMEOUT_MS = 8000 // no timings reply in 8 s -> play the whole surah instead

// Hafs 'an 'Asim, murattal; all 114 surahs verified live (9 Dec 2026). One list, easy to swap.
// Order = picker order in DESIGN §4.
// v0.4: enShort/enFull = the API's `name_latin` (GET /v4/reciters/{code}?locale=en, 9 Dec 2026), fixed here.
export const RECITERS = [
  { id: 'mishary-alafasy/r1', short: 'العفاسي', full: 'مشاري العفاسي', enShort: 'Alafasi', enFull: 'Mishary Alafasi' },
  { id: 'ahmad-ajmi/r1', short: 'العجمي', full: 'أحمد بن علي العجمي', enShort: 'Al-Ajmy', enFull: 'Ahmad Al-Ajmy' },
  { id: 'abdulrahman-sudais/r1', short: 'السديس', full: 'عبدالرحمن السديس', enShort: 'Alsudaes', enFull: 'Abdulrahman Alsudaes' },
  { id: 'maher-muaiqly/r1', short: 'المعيقلي', full: 'ماهر المعيقلي', enShort: 'Al Meaqli', enFull: 'Maher Al Meaqli' },
  { id: 'mahmoud-husary/r1', short: 'الحصري', full: 'محمود خليل الحصري', enShort: 'Al-Hussary', enFull: 'Mahmoud Khalil Al-Hussary' },
  { id: 'muhammad-minshawi/r1', short: 'المنشاوي', full: 'محمد صديق المنشاوي', enShort: 'Al-Minshawi', enFull: 'Mohammed Siddiq Al-Minshawi' }
]
export const reciterName = (r, lang = 'ar', long = false) => (lang === 'en' ? (long ? r.enFull : r.enShort) : (long ? r.full : r.short))
export const DEFAULT_RECITER = 'mahmoud-husary/r1' // Husary on first run
export const REPEAT_MODES = ['off', 'one', 'next']
export const DEFAULT_REPEAT = 'next' // continue to the next surah
export const SLEEP_MODES = ['off', 15, 30, 60, 'end']
export const SPEEDS = [0.75, 1, 1.25, 1.5, 2]
export const DEFAULT_RATE = 1
export const RATE_MIN = 0.75
export const RATE_MAX = 2
export const validRate = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.max(RATE_MIN, Math.min(RATE_MAX, Math.round(v * 100) / 100)) : DEFAULT_RATE)
export const stepRate = (cur, dir) => {
  const r = validRate(cur)
  if (dir > 0) return SPEEDS.find((s) => s > r + 0.001) ?? SPEEDS[SPEEDS.length - 1]
  if (dir < 0) return [...SPEEDS].reverse().find((s) => s < r - 0.001) ?? SPEEDS[0]
  return r
}

export { WATCHDOG_MS, RETRY_DELAY_MS, MAX_RETRIES, BUFFER_SHOW_MS, PREV_RESTART_S, VOLUME_SAVE_MS, SURAH_COUNT, TIMINGS_TIMEOUT_MS }
