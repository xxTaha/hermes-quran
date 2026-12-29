// Writes data/feelings.js + the exact Tanzil snippets into the generated block of desktop/plugin.js.
// Run: node tools/embed-feelings.mjs        (rebuilds the plugin)
//      node tools/embed-feelings.mjs --check (exit 1 when the block is stale; tests run the same check)
// The plugin is one disk file with only 3 allowed imports, so the data is embedded, never imported.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { FEELINGS, PICKS, BASIS_LABEL } from '../data/feelings.js'

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
export const PLUGIN = root('desktop/plugin.js')
export const TANZIL = root('data/tanzil/quran-simple.txt')
export const BEGIN = '// BEGIN GENERATED FEELINGS'
export const END = '// END GENERATED FEELINGS'

// "s|a|text" lines -> Map("s:a" -> text). The copyright block (# lines) and blanks are skipped.
export function readTanzil(path = TANZIL) {
  const map = new Map()
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const m = /^(\d+)\|(\d+)\|(.*)$/.exec(line)
    if (m) map.set(`${m[1]}:${m[2]}`, m[3])
  }
  return map
}

// Exact words [first..last] of one ayah, joined by the file's own single spaces (a true substring of the line).
export function snippet(tanzil, { surah, ayah, words: [first, last] }) {
  const line = tanzil.get(`${surah}:${ayah}`)
  if (line === undefined) throw new Error(`no Tanzil line ${surah}:${ayah}`)
  const all = line.split(' ')
  if (!(first >= 0 && last >= first && last < all.length)) throw new Error(`bad word range ${surah}:${ayah}`)
  return all.slice(first, last + 1).join(' ')
}

// The plugin gets only what it shows or plays: sourceUrl and draft stay in data/feelings.js (docs, review).
export const EMBED_FIELDS = ['feeling', 'surah', 'ayahFrom', 'ayahTo', 'whole', 'basis']
export const embeddedPick = (p) => Object.fromEntries(EMBED_FIELDS.filter((k) => k in p).map((k) => [k, p[k]]))

export function block(tanzil = readTanzil()) {
  const feelings = FEELINGS.map((f) => ({ ...f, line2: { ...f.line2, text: snippet(tanzil, f.line2) } }))
  const picks = PICKS.map(embeddedPick)
  const rows = (list) => list.map((x) => `  ${JSON.stringify(x)}`).join(',\n')
  return [
    `${BEGIN} — node tools/embed-feelings.mjs (data/feelings.js + Tanzil Simple text). Do not edit by hand.`,
    '// Quran text: Tanzil Quran Text (Simple, v1.1), Copyright (C) 2007-2026 Tanzil Project, CC BY 3.0,',
    '// https://tanzil.net — verbatim word ranges; checked byte-for-byte by tests/feelings.test.mjs.',
    `export const BASIS_LABEL = ${JSON.stringify(BASIS_LABEL)}`,
    `export const FEELINGS = [\n${rows(feelings)}\n]`,
    `export const PICKS = [\n${rows(picks)}\n]`,
    END
  ].join('\n')
}

export function embed(src, generated) {
  const a = src.indexOf(BEGIN)
  const b = src.indexOf(END)
  if (a < 0 || b < a) throw new Error('generated-feelings markers not found in desktop/plugin.js')
  return src.slice(0, a) + generated + src.slice(b + END.length)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--check')) {
    const src = readFileSync(PLUGIN, 'utf8')
    const next = embed(src, block())
    if (next !== src) { console.error('desktop/plugin.js feelings block is stale: run node tools/embed-feelings.mjs'); process.exit(1) }
    console.log('feelings block up to date')
  } else {
    import('./build-plugin.mjs').then(({ writePlugin }) => writePlugin())
  }
}
