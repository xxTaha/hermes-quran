// ---------------------------------------------------------------------------------------------
// Styles: scoped to .q-root, Hermes theme variables with fallbacks.
// ---------------------------------------------------------------------------------------------
export const STYLE_ID = 'quran-plugin-style'
import CSS from './base.css'
import ORBIT_CSS from './orbit.css'
import PEARL_CSS from './pearl.css'

export function injectStyle() {
  if (typeof document === 'undefined' || !document.head) return () => {}
  document.getElementById?.(STYLE_ID)?.remove?.()
  const el = document.createElement('style')
  el.id = STYLE_ID
  el.textContent = CSS + ORBIT_CSS + PEARL_CSS
  document.head.append(el)
  return () => el.remove()
}
