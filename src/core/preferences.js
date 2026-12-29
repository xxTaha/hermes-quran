export const LANGS = ['ar', 'en']
export const DEFAULT_LANG = 'ar'
export const validLang = (l) => (LANGS.includes(l) ? l : DEFAULT_LANG)
// v0.5a theme switch: the stored preference; unknown or missing -> 'auto'.
export const THEME_PREFS = ['auto', 'light', 'dark']
export const DEFAULT_THEME_PREF = 'auto'
export const validThemePref = (p) => (THEME_PREFS.includes(p) ? p : DEFAULT_THEME_PREF)
// Effective theme: 'auto' follows the host (detected); 'light'/'dark' win over it. Junk detected -> light.
export const resolveTheme = (pref, detected) => {
  const p = validThemePref(pref)
  return p === 'auto' ? (detected === 'dark' ? 'dark' : 'light') : p
}
// Radiogroup keys (§1 a11y): arrows follow the UI direction (ArrowLeft is "next" in AR), Home/End jump.
// Returns the new pref, or null when the key is not handled.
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
