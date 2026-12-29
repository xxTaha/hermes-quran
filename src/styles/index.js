// ---------------------------------------------------------------------------------------------
// Styles: scoped to .q-root, Hermes theme variables with fallbacks.
// ---------------------------------------------------------------------------------------------
export const STYLE_ID = 'quran-plugin-style'
import CSS from './base.css'

// Reserve the transport and full volume row, including while a practice summary
// is visible. Only the sky may shrink. Its 586 x 254 canvas keeps its ratio.
// The single-column layout scrolls below the player. In two columns the parent
// already excludes the header, so its full height is the available space.
import ORBIT_CSS from './orbit.css'

import ORBIT_FIT_CSS from './orbit-fit.css'

import PEARL_CSS from './pearl.css'

export function injectStyle() {
  if (typeof document === 'undefined' || !document.head) return () => {}
  document.getElementById?.(STYLE_ID)?.remove?.()
  const el = document.createElement('style')
  el.id = STYLE_ID
  el.textContent = CSS + ORBIT_CSS + ORBIT_FIT_CSS + PEARL_CSS
  document.head.append(el)
  return () => el.remove()
}
