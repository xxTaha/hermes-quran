// ---------------------------------------------------------------------------------------------
// v0.5a Quran text. QT (114 per-surah chunks) / QT_COUNTS / QT_SHA256 are generated into
// the QT block at the very end of this file (scripts/embed-tanzil.mjs). Rule: never render text unless
// verifyText() said 'text'. Nothing here touches QT at import time.
// ---------------------------------------------------------------------------------------------
export const TEXT_MODE = 'text'
export const MARKER_MODE = 'markers'
// Preserve QT[index] and QT.join() without decoding the Mushaf at plugin startup.
// Replace each getter with the decoded string after its first successful read.
function lazySurahs(encoded) {
  const result = []
  let decoder
  encoded.forEach((value, index) => {
    Object.defineProperty(result, index, {
      enumerable: true, configurable: true,
      get() {
        decoder ??= new TextDecoder('utf-8', { fatal: true })
        const bytes = Uint8Array.fromBase64
          ? Uint8Array.fromBase64(value)
          : Uint8Array.from(atob(value), c => c.charCodeAt(0))
        const text = decoder.decode(bytes)
        Object.defineProperty(result, index, { value: text, configurable: false })
        return text
      }
    })
  })
  return result
}

export { lazySurahs }
