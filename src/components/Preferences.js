import { LANGS, THEME_PREFS, themeKey } from '../core/preferences.js'
import { T } from '../data/locales.js'
import { useAtom } from '../core/state.js'
import { h, useLang, PATHS } from './shared.js'

// v0.4: «ع | EN» segmented toggle in the page header. Fixed LTR order; each button is labelled in its own language.
function LangToggle({ player }) {
  const { lang, t } = useLang(player)
  return h('div', { role: 'group', 'aria-label': t.langLabel, className: 'q-seg', dir: 'ltr' },
    LANGS.map((id) => {
      const s = T(id)
      return h('button', {
        key: id, type: 'button', className: 'q-pill q-seg-btn', lang: id, 'aria-pressed': String(lang === id),
        'aria-label': id === 'ar' ? s.langArFull : s.langEnFull, title: id === 'ar' ? s.langArFull : s.langEnFull,
        onClick: () => player.setLang(id)
      }, id === 'ar' ? s.langAr : s.langEn)
    }))
}

// v0.5a: Auto / Light / Dark radiogroup, placed before «ع | EN». Icon-only segments (30×28) with aria-label
// and title; roving tabIndex; arrows follow the UI direction (themeKey). Same pill styling as LangToggle.
const THEME_ICONS = {
  auto: [h('circle', { key: 'o', cx: 12, cy: 12, r: 8 }), h('path', { key: 'f', d: 'M12 4a8 8 0 0 0 0 16z', fill: 'currentColor', stroke: 'none' })],
  light: [h('circle', { key: 'o', cx: 12, cy: 12, r: 4 }),
    h('path', { key: 'r', d: 'M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8' })],
  dark: [h('path', { key: 'm', d: PATHS.moon })]
}
const themeIcon = (id) => h('svg', {
  width: 16, height: 16, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', className: 'q-icon'
}, THEME_ICONS[id])
const themeName = (id, t) => ({ auto: t.themeAuto, light: t.themeLight, dark: t.themeDark })[id]
export function ThemeToggle({ player }) {
  const pref = useAtom(player.s.themePref)
  const { lang, t } = useLang(player)
  const onKeyDown = (e) => {
    const next = themeKey(e.key, pref, lang)
    if (!next) return
    e.preventDefault()
    player.setThemePref(next)
    e.currentTarget.querySelector?.(`[data-theme-id=${next}]`)?.focus?.()
  }
  return h('div', { role: 'radiogroup', 'aria-label': t.themeLabel, className: 'q-seg q-theme-seg', onKeyDown },
    THEME_PREFS.map((id) => h('button', {
      key: id, type: 'button', role: 'radio', className: 'q-pill q-seg-btn q-theme-btn', 'data-theme-id': id,
      'aria-checked': String(pref === id), tabIndex: pref === id ? 0 : -1,
      'aria-label': themeName(id, t), title: themeName(id, t),
      onClick: () => player.setThemePref(id)
    }, themeIcon(id))))
}

export { LangToggle }
