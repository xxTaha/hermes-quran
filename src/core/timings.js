// §6 sync. Timings body -> rows [[ayah, startMs, endMs]] sorted by start, or null (no tracking).
export function parseTimings(body) {
  const d = body?.data
  if (!d || !Array.isArray(d.ayahs)) return null
  const rows = d.ayahs.filter((x) => Array.isArray(x) && x.length >= 3 && x.slice(0, 3).every(Number.isFinite) && x[2] >= x[1])
    .map((x) => [x[0], x[1], x[2]]).sort((a, b) => a[1] - b[1])
  return rows.length ? rows : null
}
// Binary search: the row whose start is the last one <= ms. Before the first ayah -> -1; in a gap or after the
// end the previous ayah stays. Returns the row index (ayahAt returns its ayah number).
export function rowAt(rows, ms) {
  if (!Array.isArray(rows) || !rows.length || !Number.isFinite(ms)) return -1
  let lo = 0
  let hi = rows.length - 1
  let at = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (rows[mid][1] <= ms) { at = mid; lo = mid + 1 } else hi = mid - 1
  }
  return at
}
export function ayahAt(rows, ms) {
  const i = rowAt(rows, ms)
  return i < 0 ? -1 : rows[i][0] < 0 ? -1 : rows[i][0]
}
// Split ayah: switch to part i at start + (end - start) × wordsOnEarlierPages / totalWords (no word timings).
export function splitTimes(parts, startMs, endMs) {
  const total = parts.reduce((n, p) => n + p.words, 0)
  let before = 0
  return parts.map((p) => { const t = startMs + ((endMs - startMs) * before) / total; before += p.words; return t })
}
// The page the recitation is on at ms, or null (no timings / before the first ayah).
export function targetPage(layout, rows, ms) {
  const i = rowAt(rows, ms)
  if (i < 0 || !layout) return null
  const [a, start, end] = rows[i]
  if (a < 0) return null
  if (a === 0) return 0
  const parts = layout.ayahSplit[a]
  if (!parts) return layout.ayahStart[a]?.page ?? null
  const times = splitTimes(parts, start, end)
  let p = parts[0].page
  times.forEach((t, k) => { if (ms >= t) p = parts[k].page })
  return p
}
