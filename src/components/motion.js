import { sdk, useEffect, useState } from '../host.js'
import { useAtom } from '../core/state.js'
import { bookFit } from '../mushaf/layout.js'
import { bookMotion } from '../mushaf/navigation.js'

const DEFAULT_FIT = bookFit(360, Infinity, 800)
const sameFit = (a, b) => !!a && !!b && a.mode === b.mode && a.W === b.W && a.H === b.H && a.lines === b.lines && a.fontPx === b.fontPx
// Two frames later: the closed styles are painted, so the opening transition really runs.
const afterPaint = (fn) => {
  const raf = globalThis.requestAnimationFrame
  if (typeof raf !== 'function') return void setTimeout(fn, 32)
  raf(() => raf(fn))
}
const REDUCED_Q = '(prefers-reduced-motion: reduce)'
// Reduced motion: the media query (live), unless the preview forces it through bookMotion.reduced.
function useReducedMotion() {
  const forced = useAtom(bookMotion.reduced)
  const [media, setMedia] = useState(() => !!globalThis.matchMedia?.(REDUCED_Q)?.matches)
  useEffect(() => {
    const mql = globalThis.matchMedia?.(REDUCED_Q)
    if (!mql?.addEventListener) return undefined
    const on = () => setMedia(!!mql.matches)
    mql.addEventListener('change', on)
    return () => mql.removeEventListener('change', on)
  }, [])
  return forced === null || forced === undefined ? media : !!forced
}

// Frame-budgeted animation loop: uses SDK createBudgetedLoop when present, else capped rAF.
// Never schedules frames while idle, hidden, or disposed.
function createSurfaceLoop(draw, { fps = 30, idleWhen }) {
  if (typeof sdk.createBudgetedLoop === 'function') {
    let disposed = false
    const loop = sdk.createBudgetedLoop(() => { if (!disposed) draw(performance.now()) }, { fps, pauseWhenUnfocused: true, idleWhen })
    return {
      wake: () => { if (!disposed) { draw(performance.now()); loop.wake?.() } },
      dispose: () => { disposed = true; loop.dispose?.() }
    }
  }
  let frame = 0
  let last = 0
  let disposed = false
  const interval = 1000 / Math.max(1, fps)
  function tick(now) {
    frame = 0
    if (disposed) return
    if (!last || now - last >= interval) {
      draw(now)
      last = now
    }
    if (!disposed && !idleWhen()) frame = requestAnimationFrame(tick)
  }
  return {
    wake: () => { last = 0; if (!disposed && !frame) frame = requestAnimationFrame(tick) },
    dispose: () => { disposed = true; cancelAnimationFrame(frame); frame = 0 }
  }
}

export { DEFAULT_FIT, sameFit, afterPaint, useReducedMotion, createSurfaceLoop }
