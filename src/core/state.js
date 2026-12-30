import { useSyncExternalStore } from '../host.js'

// ---------------------------------------------------------------------------------------------
// Tiny atom (get / set / listen) + hook and guarded host timing/event/coordination helpers.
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

// Cross-window playback coordination so two Desktop windows never recite over each other.
function createPlaybackBus(channelName, onOtherPlay) {
  const sender = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
  let bus = null
  try {
    if (typeof globalThis.BroadcastChannel === 'function') {
      bus = new globalThis.BroadcastChannel(channelName)
      bus.unref?.()
      bus.onmessage = (event) => {
        if (event.data?.type === 'play' && event.data.sender !== sender) onOtherPlay()
      }
    }
  } catch { bus = null }
  return {
    announce: () => { try { bus?.postMessage({ type: 'play', sender }) } catch { /* ignore */ } },
    close: () => { try { bus?.close() } catch { /* ignore */ } bus = null }
  }
}

// Guarded OS MediaSession integration (hardware media keys + Now Playing metadata).
function bindMediaSession(handlers) {
  const ms = globalThis.navigator?.mediaSession
  const registered = []
  if (ms && typeof ms.setActionHandler === 'function') {
    for (const [name, fn] of handlers) {
      try { ms.setActionHandler(name, fn); registered.push(name) } catch { /* unsupported action */ }
    }
  }
  return {
    update: (playbackState, meta) => {
      if (!ms) return
      try {
        ms.playbackState = playbackState
        if (meta && typeof globalThis.MediaMetadata === 'function') {
          ms.metadata = new globalThis.MediaMetadata(meta)
        }
      } catch { /* best effort */ }
    },
    dispose: () => {
      if (!ms || typeof ms.setActionHandler !== 'function') return
      for (const name of registered.splice(0)) {
        try { ms.setActionHandler(name, null) } catch { /* ignore */ }
      }
    }
  }
}

// Privacy: the chosen feeling lives ONLY in these module atoms (memory). It is never written to
// ctx.storage, a URL or a request, and it is cleared on tab switch and on dispose. The player never sees it.
export const feelingUi = { tab: atom('surahs'), feeling: atom(null), lastCard: atom(null) }
export function resetFeelingUi() {
  feelingUi.feeling.set(null)
  feelingUi.lastCard.set(null)
  feelingUi.tab.set('surahs')
}

export { useAtom, laterFn, listenFn, asCancel, createPlaybackBus, bindMediaSession }
