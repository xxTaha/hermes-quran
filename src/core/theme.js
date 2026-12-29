import { themeFromColor } from './playback.js'
import { listenFn } from './state.js'

// Theme watcher: data-q-theme follows the host. Detect from the page root's parent text colour
// (body before the page mounts); re-run on html/body attribute changes and on OS colour-scheme changes.
export function createThemeWatcher(ctx, theme, env = globalThis) {
  const listen = listenFn(ctx)
  let anchor = null
  let observer = null
  let offMedia = null
  const detect = () => {
    try {
      const el = anchor?.parentElement ?? env.document?.body
      const color = el && typeof env.getComputedStyle === 'function' ? env.getComputedStyle(el).color : ''
      theme.set(themeFromColor(color))
    } catch {
      theme.set('light')
    }
  }
  const start = () => {
    const root = env.document?.documentElement
    if (!observer && typeof env.MutationObserver === 'function' && root) {
      observer = new env.MutationObserver(detect)
      const opts = { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] }
      observer.observe(root, opts)
      if (env.document.body) observer.observe(env.document.body, opts)
    }
    if (!offMedia && typeof env.matchMedia === 'function') {
      const mql = env.matchMedia('(prefers-color-scheme: dark)')
      if (mql && typeof mql.addEventListener === 'function') offMedia = listen(mql, 'change', detect)
    }
    detect()
  }
  return {
    start,
    detect,
    // Stable ref callback for the page root (React calls it with null on unmount).
    attach: (node) => { if (!node) return; anchor = node; start() },
    dispose: () => {
      observer?.disconnect(); observer = null
      if (typeof offMedia === 'function') offMedia()
      offMedia = null
      anchor = null
    }
  }
}
