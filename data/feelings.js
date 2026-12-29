// «بحسب الشعور» mapping for the quran plugin v0.3 — the source of truth.
// See docs/feelings-sources.md for the source link associated with each selection.
// The card's short ayah line (`line2`) is a word range of one ayah; tools/embed-feelings.mjs slices the exact
// text from the bundled Tanzil file (data/tanzil/quran-simple.txt) and writes FEELINGS + PICKS + snippets into
// desktop/plugin.js (the disk plugin is one file and may not import this module). tests/feelings.test.mjs
// checks the two stay equal.
//
// PICKS row: { feeling, surah, ayahFrom, ayahTo } or { feeling, surah, whole: true }, basis[], sourceUrl.
// basis: ayah = the ayah itself speaks to the state · hadith = sahih hadith · scholar = scholar/fatwa ·
//        site = surahquran.com list selection (not a scholar ruling; shown as «موقع»).
// `draft: true` = from editorial draft list, no research source; sourceUrl then points at the ayah on quran.com.

export const BASIS_LABEL = { ayah: 'آية', hadith: 'حديث', scholar: 'عالم', site: 'موقع' }

// line2: { surah, ayah, words: [first, last] } — 0-based, inclusive word indexes in the Tanzil Simple line.
export const FEELINGS = [
  { id: '01', name: 'ضيق', motif: 'arcs', hue: '#5B6FB8', line2: { surah: 94, ayah: 6, words: [0, 3] } },
  { id: '02', name: 'حزن', motif: 'crescent', hue: '#6B62B8', line2: { surah: 9, ayah: 40, words: [18, 22] } },
  { id: '03', name: 'قلق وخوف', motif: 'star8', hue: '#3F7F8C', line2: { surah: 3, ayah: 173, words: [13, 16] } },
  { id: '04', name: 'طمأنينة', motif: 'circles', hue: '#4E8A6A', line2: { surah: 13, ayah: 28, words: [7, 11] } },
  { id: '05', name: 'شكر', motif: 'rays', hue: '#B0893A', line2: { surah: 14, ayah: 7, words: [3, 5] } },
  { id: '06', name: 'رجاء وتوبة', motif: 'arch', hue: '#A8627A', line2: { surah: 39, ayah: 53, words: [8, 12] } },
  { id: '07', name: 'صبر', motif: 'lines', hue: '#7A6A58', line2: { surah: 2, ayah: 153, words: [8, 11] } },
  { id: '08', name: 'غضب', motif: 'wave', hue: '#B0604A', line2: { surah: 3, ayah: 134, words: [5, 9] } },
  { id: '09', name: 'حيرة', motif: 'compass', hue: '#8A5FB0', line2: { surah: 1, ayah: 6, words: [0, 2] } },
  { id: '10', name: 'وحدة', motif: 'dot', hue: '#4F7EA0', line2: { surah: 57, ayah: 4, words: [29, 33] } }
]

const IW_236671 = 'https://islamweb.net/en/fatwa/236671'
const IW_5709 = 'https://www.islamweb.net/ar/fatwa/5709'
const IQ_141318 = 'https://islamqa.info/ar/answers/141318'
const SQ = 'https://surahquran.com/ayat-alsakina.html'
const qc = (s, a, b) => `https://quran.com/${s}${a ? `/${a}${b && b !== a ? `-${b}` : ''}` : ''}`

const r = (feeling, surah, ayahFrom, ayahTo, basis, sourceUrl, extra = {}) =>
  ({ feeling, surah, ayahFrom, ayahTo, basis, sourceUrl: sourceUrl ?? qc(surah, ayahFrom, ayahTo), ...extra })
const w = (feeling, surah, basis, sourceUrl, extra = {}) =>
  ({ feeling, surah, whole: true, basis, sourceUrl: sourceUrl ?? qc(surah), ...extra })

export const PICKS = [
  // 01 ضيق / هم
  w('01', 94, ['ayah'], IW_236671),
  w('01', 93, ['ayah']),
  r('01', 12, 86, 86, ['ayah']),
  r('01', 13, 28, 28, ['ayah'], 'https://www.islamweb.net/ar/fatwa/138888'),
  r('01', 21, 87, 88, ['ayah', 'hadith'], 'https://sunnah.com/tirmidhi:3505'),
  w('01', 1, ['scholar'], IW_5709), // الفاتحة + آية الكرسي + المعوذتان: one pick, four rows
  r('01', 2, 255, 255, ['scholar'], IW_5709),
  w('01', 113, ['scholar'], IW_5709),
  w('01', 114, ['scholar'], IW_5709),
  // 02 حزن
  r('02', 12, 86, 86, ['ayah']),
  r('02', 9, 40, 40, ['ayah']),
  r('02', 3, 139, 139, ['ayah']),
  r('02', 94, 5, 6, ['scholar'], IW_236671), // الشرح 5–6 + الطلاق 7: one pick, two rows
  r('02', 65, 7, 7, ['scholar'], IW_236671),
  r('02', 48, 4, 4, ['scholar'], IQ_141318),
  // 03 قلق وخوف
  r('03', 2, 286, 286, ['ayah']),
  r('03', 3, 173, 173, ['ayah']),
  r('03', 46, 13, 13, ['ayah']),
  r('03', 13, 28, 28, ['ayah']),
  r('03', 2, 285, 286, ['hadith'], 'https://sunnah.com/bukhari:5009'),
  w('03', 113, ['scholar'], IW_5709), // الفلق + الناس (no tag on the sheet; Islamweb 5709 names the Mu'awwidhatayn)
  w('03', 114, ['scholar'], IW_5709),
  // 04 طمأنينة / سكينة — the six سكينة ayat (Ibn al-Qayyim via IslamQA), followed by editorial selections and surahquran.com's list
  r('04', 2, 248, 248, ['scholar'], IQ_141318),
  r('04', 9, 26, 26, ['scholar'], IQ_141318),
  r('04', 9, 40, 40, ['scholar'], IQ_141318),
  r('04', 48, 4, 4, ['scholar'], IQ_141318),
  r('04', 48, 18, 18, ['scholar'], IQ_141318),
  r('04', 48, 26, 26, ['scholar'], IQ_141318),
  // «الرعد 28» and «الرعد 28–29» merged into one row (28–29, both bases).
  r('04', 13, 28, 29, ['ayah', 'site'], SQ),
  r('04', 89, 27, 30, ['ayah'], undefined, { draft: true }),
  r('04', 3, 126, 126, ['site'], SQ),
  r('04', 8, 10, 10, ['site'], SQ),
  r('04', 2, 260, 260, ['site'], SQ),
  r('04', 28, 25, 25, ['site'], SQ),
  r('04', 20, 46, 47, ['site'], SQ),
  r('04', 6, 13, 13, ['site'], SQ),
  w('04', 1, ['site'], SQ),
  r('04', 2, 255, 255, ['site'], SQ),
  // 05 شكر / فرح
  r('05', 14, 7, 7, ['ayah']),
  r('05', 2, 152, 152, ['ayah']),
  r('05', 93, 11, 11, ['ayah']),
  r('05', 27, 19, 19, ['ayah']),
  w('05', 55, ['ayah'], undefined, { draft: true }),
  // 06 رجاء وتوبة
  r('06', 39, 53, 53, ['ayah']),
  r('06', 25, 70, 70, ['ayah']),
  r('06', 20, 82, 82, ['ayah']),
  r('06', 42, 25, 25, ['ayah']),
  r('06', 66, 8, 8, ['ayah'], undefined, { draft: true }),
  r('06', 71, 10, 12, ['ayah'], undefined, { draft: true }),
  // 07 صبر (editorial card)
  r('07', 2, 153, 157, ['ayah'], undefined, { draft: true }),
  r('07', 39, 10, 10, ['ayah'], undefined, { draft: true }),
  w('07', 103, ['ayah'], undefined, { draft: true }),
  // 08 غضب (research)
  r('08', 3, 134, 134, ['ayah']),
  r('08', 42, 43, 43, ['ayah']),
  r('08', 41, 34, 34, ['ayah']),
  r('08', 7, 199, 199, ['ayah']),
  // 09 حيرة (editorial card)
  w('09', 1, ['ayah'], undefined, { draft: true }),
  r('09', 18, 10, 10, ['ayah'], undefined, { draft: true }),
  r('09', 93, 7, 7, ['ayah'], undefined, { draft: true }),
  // 10 وحدة (research)
  r('10', 2, 186, 186, ['ayah']),
  r('10', 50, 16, 16, ['ayah']),
  r('10', 57, 4, 4, ['ayah']),
  r('10', 9, 40, 40, ['ayah']),
  r('10', 18, 28, 28, ['scholar'], IW_236671)
]
