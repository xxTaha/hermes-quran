import { sdk, jsx, jsxs } from '../host.js'
import { T } from '../data/locales.js'
import { useAtom } from '../core/state.js'

// ---------------------------------------------------------------------------------------------
// UI primitives, icons, popovers, and external links.
// ---------------------------------------------------------------------------------------------
const h = (type, props, ...children) => {
  const kids = children.flat().filter((c) => c !== null && c !== undefined && c !== false)
  const { key, ...p } = props ?? {}
  if (kids.length === 1) p.children = kids[0]
  else if (kids.length > 1) p.children = kids
  return key === undefined ? (kids.length > 1 ? jsxs : jsx)(type, p) : (kids.length > 1 ? jsxs : jsx)(type, p, key)
}

function useLang(player) {
  const lang = useAtom(player.s.lang)
  return { lang, t: T(lang), dir: lang === 'en' ? 'ltr' : 'rtl', sep: lang === 'en' ? ', ' : '، ' }
}

// Arabic text inside an English line (names, ayat): always marked so the browser shapes and orders it right.
const arText = (text, className) => h('span', { className, lang: 'ar', dir: 'rtl' }, text)

const PATHS = {
  play: 'M7 4v16l13-8z',
  pause: 'M7 5h3v14H7zM14 5h3v14h-3z',
  prev: 'M19 20 9 12l10-8zM5 19V5',
  next: 'M5 4l10 8-10 8zM19 5v14',
  volume: 'M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14',
  mute: 'M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6',
  repeat: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.35-4.35',
  check: 'M20 6 9 17l-5-5',
  chevron: 'M6 9l6 6 6-6',
  alert: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  close: 'M6 6l12 12M18 6 6 18'
}
const TONE_PATHS = {
  quiet: 'M9 5a8.6 8.6 0 1 0 10 11A9 9 0 0 1 9 5ZM17.5 2l1.2 3.3L22 6.5l-3.3 1.2-1.2 3.3-1.2-3.3L13 6.5l3.3-1.2Z',
  loop: 'M3 9a5 5 0 0 1 5-5h12m-3-3 3 3-3 3m4 8a5 5 0 0 1-5 5H4m3 3-3-3 3-3m5-9 1.2 2.8L16 12l-2.8 1.2L12 16l-1.2-2.8L8 12l2.8-1.2Z',
  close: 'M6 6 18 18M6 18 18 6',
  minus: 'M6 12h12',
  plus: 'M6 12h12M12 6v12',
  stop: 'M6 6h12v12H6z',
  start: 'M7 4 20 12 7 20Z'
}
const FILLED = new Set(['play', 'pause'])
function icon(name, size = 20) {
  const filled = FILLED.has(name)
  return h('svg', {
    width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false',
    fill: filled ? 'currentColor' : 'none', stroke: filled ? 'none' : 'currentColor',
    strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', className: 'q-icon'
  }, h('path', { d: PATHS[name] }))
}

function toneIcon(name) {
  return h('svg', {
    viewBox: '0 0 24 24', width: 17, height: 17, 'aria-hidden': true,
    fill: 'none', stroke: 'currentColor', strokeWidth: 1.55, strokeLinecap: 'round', strokeLinejoin: 'round'
  }, h('path', { d: TONE_PATHS[name] }))
}

function soundShade(value) {
  const t = Math.max(0, Math.min(1, (value - 27) / 65))
  const color = (val) => val[0].map((c, i) => Math.round(c + (val[1][i] - c) * t)).join(' ')
  return {
    '--pos': value + '%', '--intense': value / 100, '--warm': t,
    '--sun': color([[170, 210, 255], [255, 157, 48]]),
    '--beam': color([[224, 237, 255], [255, 222, 140]]),
    '--sunY': (73 - 40 * (value / 100)) + '%',
    '--land': color([[95, 132, 174], [224, 91, 16]])
  }
}

function spinner() {
  const G = sdk.GlyphSpinner
  return typeof G === 'function' || (G && typeof G === 'object') ? h(G, {}) : h('span', { className: 'q-spin', 'aria-hidden': 'true' }, '…')
}

function ExternalLink({ player, href, children }) {
  return h('a', {
    href, target: '_blank', rel: 'noopener noreferrer',
    onClick: (e) => { if (player?.openExternal?.(href)) e.preventDefault() }
  }, children)
}

// Popover: SDK Popover (Radix) when present, else a minimal inline fallback.
// The theme comes only from the player's effective `theme` atom (no per-popover DOM detection).
function Pop({ player, open, keepFocus = false, onOpenChange, trigger, children, label, side = 'bottom', align = 'start', className = '', style }) {
  const theme = useAtom(player.s.theme)
  const { lang, dir } = useLang(player)
  const { Popover, PopoverTrigger, PopoverContent } = sdk
  const popStyle = { ...(style ?? {}), colorScheme: theme }
  if (Popover && PopoverTrigger && PopoverContent) {
    return h(Popover, { open, onOpenChange },
      h(PopoverTrigger, { asChild: true }, trigger),
      h(PopoverContent, {
        side, align, 'aria-label': label,
        onOpenAutoFocus: className === 'q-mini' ? (e) => {
          e.preventDefault()
          if (!keepFocus) e.target.focus({ preventScroll: true })
        } : undefined,
        // Radix normally restores focus to the trigger, even for a keyboard
        // toggle from the composer. Leave an existing outside selection alone.
        onCloseAutoFocus: className === 'q-mini' ? (e) => {
          const active = document.activeElement
          if (active && active !== document.body && !e.target?.contains?.(active)) e.preventDefault()
        } : undefined,
        className: `q-pop ${className}`, 'data-q-theme': theme, style: popStyle
      },
      h('div', { dir, lang, className: 'q-pop-body' }, children)))
  }
  return h('span', { className: 'q-pop-anchor', onKeyDown: (e) => { if (e.key === 'Escape') onOpenChange(false) } },
    trigger,
    open ? h('div', { role: 'dialog', 'aria-label': label, className: `q-pop q-pop-fallback ${className}`, 'data-q-theme': theme, dir, lang, style: popStyle }, children) : null)
}

function IconButton({ label, name, onClick, pressed, disabled, className = '', size = 20, children }) {
  return h('button', {
    type: 'button', className: `q-ibtn ${className}`, title: label, 'aria-label': label,
    'aria-pressed': pressed === undefined ? undefined : String(!!pressed),
    'aria-disabled': disabled ? 'true' : undefined,
    onClick: (e) => { if (disabled) { e.preventDefault(); return } onClick?.(e) }
  }, icon(name, size), children)
}

function moveFocus(container, selector, e) {
  const items = [...container.querySelectorAll(selector)]
  const i = items.indexOf(document.activeElement)
  const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key]
  if (to === undefined) return false
  e.preventDefault()
  items[Math.max(0, Math.min(items.length - 1, to))]?.focus()
  return true
}

export { h, useLang, arText, PATHS, icon, toneIcon, soundShade, spinner, ExternalLink, Pop, IconButton, moveFocus }
