import { readFileSync, writeFileSync } from 'node:fs'
import { FEELINGS, PICKS, BASIS_LABEL } from '../data/feelings.js'

const doc = new URL('../docs/feelings-sources.md', import.meta.url)
const themes = {
  '01': 'Distress', '02': 'Sadness', '03': 'Anxiety and fear', '04': 'Tranquility',
  '05': 'Gratitude', '06': 'Hope and repentance', '07': 'Patience', '08': 'Anger',
  '09': 'Uncertainty', '10': 'Loneliness'
}
const rows = [
  '# By feeling · بحسب الشعور', '',
  'اختيارات للاستماع والتدبر. لا تعني الإحالة إلى آية أو حديث تخصيص تلاوة بعينها لشعور ما. تعني علامة «اختيار تحريري» أن الرابط يحيل إلى النص وحده دون مصدر مستقل لهذا الربط.', '',
  'These are listening suggestions for reflection. A reference gives context for the passage. It does not establish a prescribed recitation for that feeling. Entries marked editorial link directly to the passage without a separate source for the association.', '',
  'The basis labels refer to the verse itself (آية), a related hadith (حديث), scholarly commentary (عالم) or a website list (موقع).', '',
  'Generated from [the listening catalogue](../data/feelings.js) with `node tools/feeling-references.mjs`.', ''
]
for (const card of FEELINGS) {
  rows.push('## ' + card.name + ' · ' + themes[card.id], '',
    '| Surah and ayahs | Basis | Reference |', '| --- | --- | --- |')
  for (const pick of PICKS.filter(p => p.feeling === card.id)) {
    const { surah, ayahFrom, ayahTo, whole, basis, sourceUrl, draft } = pick
    const range = whole ? ' (full)' : ':' + ayahFrom + (ayahFrom === ayahTo ? '' : '–' + ayahTo)
    const label = basis.map(key => BASIS_LABEL[key]).join(' + ') + (draft ? ' · اختيار تحريري / Editorial' : '')
    const domain = new URL(sourceUrl).hostname.replace(/^www\./, '')
    rows.push('| ' + surah + range + ' | ' + label + ' | [' + domain + '](' + sourceUrl + ') |')
  }
  rows.push('')
}
const markdown = rows.join('\n')
if (process.argv.includes('--check')) {
  if (readFileSync(doc, 'utf8') !== markdown) throw Error('Run node tools/feeling-references.mjs')
} else {
  writeFileSync(doc, markdown)
}
