import { QT_SHA256, QT } from 'quran:text'

// ---------------------------------------------------------------------------------------------
// Quran text: lazy UTF-8 Base64 decoder, verbatim access, tokenization, and SHA-256 gate.
// Rule: never render text unless verifyText() said 'text'. Nothing here touches QT at import time.
// ---------------------------------------------------------------------------------------------
export const TEXT_MODE = 'text'
export const MARKER_MODE = 'markers'

// Preserve QT[index] and QT.join() without decoding the Mushaf at plugin startup.
// Replace each getter with the decoded string after its first successful read.
export function lazySurahs(encoded) {
  const result = []
  let decoder
  encoded.forEach((value, index) => {
    Object.defineProperty(result, index, {
      enumerable: true, configurable: true,
      get() {
        decoder ??= new TextDecoder('utf-8', { fatal: true })
        const bytes = Uint8Array.fromBase64
          ? Uint8Array.fromBase64(value)
          : Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
        const text = decoder.decode(bytes)
        Object.defineProperty(result, index, { value: text, configurable: false })
        return text
      }
    })
  })
  return result
}

const qtSurahs = new Map()
// Ayah texts of surah n (1..114), index 0 = ayah 1. Touches only QT[n-1], split once on first use.
export function getSurahAyahs(n) {
  const k = Number(n)
  if (!Number.isInteger(k) || k < 1 || k > QT.length) return []
  if (!qtSurahs.has(k)) qtSurahs.set(k, QT[k - 1].split('\n'))
  return qtSurahs.get(k).slice()
}
// The whole text as one string (what QT_SHA256 covers). Built on demand only.
export const quranText = () => QT.join('\n')

// Tanzil prefixes the basmalah to ayah 1 of every surah except 1 (where it IS ayah 1) and 9 (none).
// It is sliced from the data (first 4 words), never compared to a constant.
export const BASMALAH_WORDS = 4
export function splitBasmalah(surah, ayah1) {
  const text = String(ayah1 ?? '')
  if (surah === 1 || surah === 9) return { basm: null, rest: text }
  const words = text.split(' ')
  if (words.length <= BASMALAH_WORDS) return { basm: null, rest: text }
  return { basm: words.slice(0, BASMALAH_WORDS).join(' '), rest: words.slice(BASMALAH_WORDS).join(' ') }
}

// Tokens for line breaking: split on U+0020 only. Pause marks (U+06D6–U+06ED) glue to previous word;
// U+06DE (rub el-hizb) glues to next. tokens.join(' ') === text, always.
const MARK_ONLY = /^[\u06D6-\u06ED]+$/
export function tokenizeAyah(text) {
  const out = []
  let pending = null
  for (const w of String(text ?? '').split(' ')) {
    if (w === '\u06DE') { pending = pending === null ? w : `${pending} ${w}`; continue }
    if (MARK_ONLY.test(w) && out.length && pending === null) { out[out.length - 1] += ` ${w}`; continue }
    out.push(pending === null ? w : `${pending} ${w}`)
    pending = null
  }
  if (pending !== null) { if (out.length) out[out.length - 1] += ` ${pending}`; else out.push(pending) }
  return out
}

const toHex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
// Runtime gate: SHA-256 of the bundled text must equal the pinned hash. Any mismatch or error -> marker mode.
let qtVerdict = null
let qtVerdictNow = null
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0))
export function verifyText({ text = quranText, sha = QT_SHA256, subtle = globalThis.crypto?.subtle } = {}) {
  const run = async () => {
    try {
      await nextTask()
      const body = typeof text === 'function' ? text() : text
      if (!subtle || typeof subtle.digest !== 'function' || typeof body !== 'string') return MARKER_MODE
      const hex = toHex(await subtle.digest('SHA-256', new TextEncoder().encode(body)))
      return hex === sha ? TEXT_MODE : MARKER_MODE
    } catch { return MARKER_MODE }
  }
  const bundled = text === quranText && sha === QT_SHA256 && subtle === globalThis.crypto?.subtle
  if (!bundled) return run()
  qtVerdict ??= run().then((v) => { qtVerdictNow = v; return v })
  return qtVerdict
}
export const textVerdict = () => qtVerdictNow
