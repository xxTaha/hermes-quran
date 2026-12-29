import { atom } from '../core/state.js'
import { readBook } from './layout.js'

// Follow / browse (§6). state = { view, follow }. Events:
//   manual {to}: browse only, follow off.  pill {view} / medallion / surah: follow on (pill jumps to the target).
//   target {view, timed}: auto-turn only while following and tracked. `fade` = this card's page change (no 3D yet).
export function bookStep(state, ev) {
  switch (ev.type) {
    case 'manual': return ev.to === state.view ? state : { view: ev.to, follow: false, fade: true }
    case 'pill': return { view: ev.view ?? state.view, follow: true, fade: ev.view !== undefined && ev.view !== state.view }
    case 'medallion': return { ...state, follow: true, fade: false }
    case 'surah': return { view: 0, follow: true, fade: true }
    case 'target':
      if (!state.follow || !ev.timed || ev.view === null || ev.view === undefined || ev.view === state.view) return state
      return { view: ev.view, follow: true, fade: true, kind: Math.abs(ev.view - state.view) === 1 ? 'turn' : 'jump' }
    default: return state
  }
}
// Keys inside the book region (§5 input mapping, fixed for both UI languages).
export function bookKey(key) {
  return { ArrowLeft: 'next', PageDown: 'next', ArrowRight: 'prev', PageUp: 'prev', Home: 'first', End: 'last' }[key] ?? null
}
// v0.5c (§5 input mapping): the mushaf direction is physical, so the UI language never changes the action.
export const keyToAction = (key, _lang) => bookKey(key)
// Touch swipe: dx > 48 px, |dx| > 1.5 |dy|, under 600 ms. Rightward = next (the next page lies on the left).
export function swipeToAction(dx, dy, ms, _lang) {
  if (!(ms < 600) || !(Math.abs(dx) > 48) || !(Math.abs(dx) > 1.5 * Math.abs(dy))) return null
  return dx > 0 ? 'next' : 'prev'
}

// ---- v0.5c 3D: page turn and opening -------------------------------------
// planTurn(mode, v, dir): which leaf turns, its two faces, the static pages under it and the pages after.
// RTL rule, fixed for both UI languages: next = the LEFT leaf rotates 0 → +180° around its right edge (spine).
export function planTurn(mode, v, dir) {
  const next = dir === 'next'
  if (mode === 'spread') {
    return next
      ? { side: 'L', dir, front: 2 * v + 1, back: 2 * v + 2, under: { R: 2 * v, L: 2 * v + 3 }, after: { R: 2 * v + 2, L: 2 * v + 3 }, to: v + 1 }
      : { side: 'R', dir, front: 2 * v, back: 2 * v - 1, under: { R: 2 * v - 2, L: 2 * v + 1 }, after: { R: 2 * v - 2, L: 2 * v - 1 }, to: v - 1 }
  }
  return next
    ? { side: 'S', dir, front: v, back: null, under: { S: v + 1 }, after: { S: v + 1 }, to: v + 1 }
    : { side: 'S', dir, front: v - 1, back: null, under: { S: v }, after: { S: v - 1 }, to: v - 1 }
}
export const turnMs = (mode, fast) => (mode === 'spread' ? (fast ? 450 : 700) : (fast ? 300 : 420))
// Book state = { view, follow, fade, turn: null | { dir, plan, fast, ms } }. During a turn `view` is still the
// old view; shownView is where the book lands.
export const shownView = (s) => (s.turn ? s.turn.plan.to : s.view)
export const commitTurn = (s) => (s.turn ? { ...s, view: s.turn.plan.to, turn: null, fade: false } : s)
// A turn request while a turn runs commits that turn at once and starts the next one fast (450 ms).
// At the first or last view it is a no-op. Reduced motion never creates a leaf.
export function requestTurn(s, dir, { mode, views, reduced = false }) {
  const base = commitTurn(s)
  const to = base.view + (dir === 'next' ? 1 : -1)
  if (to < 0 || to >= views) return s.turn ? base : s
  if (reduced) return { ...base, view: to, turn: null, fade: true }
  const fast = !!s.turn
  return { ...base, turn: { dir, plan: planTurn(mode, base.view, dir), fast, ms: turnMs(mode, fast) }, fade: false }
}
// Go to a view: an adjacent view turns; a jump of more than one view is a crossfade, never several flips.
export function goTo(s, to, opts) {
  const v = Math.max(0, Math.min(opts.views - 1, to))
  const d = v - shownView(s)
  if (d === 0) return s
  if (Math.abs(d) === 1) return requestTurn(s, d > 0 ? 'next' : 'prev', opts)
  return { ...commitTurn(s), view: v, turn: null, fade: true }
}
// Opening once per app session (§2): a stored open book plays the opening on the first mount only; later
// mounts (and reduced motion) restore it open at once. session = the module flag object.
export const bookSession = { played: false }
export function openingPhase(stored, session = bookSession, reduced = false) {
  if (!readBook(stored).open) return { phase: 'closed', play: false }
  if (session.played || reduced) return { phase: 'open', play: false }
  return { phase: 'closed', play: true }
}
export const OPEN_SAFETY_MS = 1500
export const CLOSE_SAFETY_MS = 1100
// Preview/capture hooks: reduced = null (follow the media query) | true | false; freeze = null | 0.25 | 0.5 | 0.75
// pauses a running turn at that fraction (negative animation-delay) so a mid-turn screenshot is possible.
export const bookMotion = { reduced: atom(null), freeze: atom(null) }
