import { useSyncExternalStore } from '../host.js'

// ---------------------------------------------------------------------------------------------
// Tiny atom (get / set / listen) + hook and guarded host timing/event helpers.
// ---------------------------------------------------------------------------------------------
export function atom(value) {
  const listeners = new Set()
  return {
    get: () => value,
    set: (next) => {
      if (Object.is(next, value)) return
      value = next
      for (const fn of [...listeners]) fn(value)
    },
    listen: (fn) => { listeners.add(fn); return () => listeners.delete(fn) }
  }
}
const useAtom = (a) => useSyncExternalStore(a.listen, a.get, a.get)

// Guarded ctx helpers (fallbacks keep tests and older Desktop builds alive).
function laterFn(ctx) {
  if (typeof ctx.setTimeout === 'function') return (fn, ms) => ctx.setTimeout(fn, ms)
  return (fn, ms) => { const id = globalThis.setTimeout(fn, ms); return () => globalThis.clearTimeout(id) }
}
function listenFn(ctx) {
  if (typeof ctx.addEventListener === 'function') return (t, type, fn) => ctx.addEventListener(t, type, fn)
  return (t, type, fn) => { t.addEventListener(type, fn); return () => t.removeEventListener(type, fn) }
}
const asCancel = (handle) => (typeof handle === 'function' ? handle : () => globalThis.clearTimeout(handle))

// Privacy: the chosen feeling lives ONLY in these module atoms (memory). It is never written to
// ctx.storage, a URL or a request, and it is cleared on tab switch and on dispose. The player never sees it.
export const feelingUi = { tab: atom('surahs'), feeling: atom(null), lastCard: atom(null) }
export function resetFeelingUi() {
  feelingUi.feeling.set(null)
  feelingUi.lastCard.set(null)
  feelingUi.tab.set('surahs')
}

export { useAtom, laterFn, listenFn, asCancel }
