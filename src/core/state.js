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

// MediaSession is shared within the document. Its API has no handler getter,
// so use the identity of the published metadata as the ownership signal.
function bindMediaSession(handlers) {
  const ms = globalThis.navigator?.mediaSession
  let owned = null
  let disposed = false
  // The host may keep a wrapper after another owner replaces the metadata.
  // Empty this map on unload so those wrappers cannot retain the player.
  const actions = new Map(handlers)
  const registered = []
  const isOwner = () => owned !== null && ms.metadata === owned

  function update(playbackState, meta) {
    if (disposed || !ms || typeof globalThis.MediaMetadata !== 'function') return
    try {
      if (!isOwner()) {
        // Only a confirmed 'playing' event may take an unclaimed session.
        if (playbackState !== 'playing' || ms.metadata != null || ms.playbackState === 'playing') return
        registered.length = 0
      }
      const next = new globalThis.MediaMetadata(meta)
      ms.metadata = next
      owned = next
      ms.playbackState = playbackState
      if (registered.length || typeof ms.setActionHandler !== 'function') return
      for (const name of actions.keys()) {
        try {
          ms.setActionHandler(name, () => { if (!disposed && isOwner()) actions.get(name)?.() })
          registered.push(name)
        } catch { /* unsupported media key */ }
      }
    } catch { /* optional OS integration */ }
  }

  function dispose() {
    if (disposed) return
    disposed = true
    actions.clear()
    if (!isOwner()) return
    for (const name of registered) {
      try { ms.setActionHandler(name, null) } catch { /* unsupported media key */ }
    }
    try { ms.playbackState = 'none'; ms.metadata = null } catch { /* best effort */ }
    owned = null
  }
  return { update, dispose }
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
