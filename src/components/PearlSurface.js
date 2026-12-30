import { useEffect, useRef } from '../host.js'
import { useAtom } from '../core/state.js'
import { h } from './shared.js'
import { Pearl } from '../graphics/pearl.js'
import { useReducedMotion, createSurfaceLoop } from './motion.js'

function mediaProgress(player) {
  const x = player.audio()
  const duration = player.s.duration.get()
  if (player.s.status.get() === 'ended' && !player.s.range.get()) return 1
  const current = x?.src && Number.isFinite(x.currentTime) ? x.currentTime : player.s.elapsed.get()
  return duration > 0 ? Math.max(0, Math.min(1, current / duration)) : 0
}

// One budgeted loop per visible surface, independent of React's clock updates.
function PearlSurface({ player, kind, mini = false }) {
  const ref = useRef(null)
  const reduced = useReducedMotion()
  const status = useAtom(player.s.status)
  const dark = useAtom(player.s.theme) === 'dark'
  useEffect(() => {
    const canvas = ref.current
    if (!canvas || (!mini && dark)) return undefined
    let visible = typeof IntersectionObserver !== 'function'
    const animate=!reduced && status==='playing'
    const draw = (now) => {
      if (document.hidden || !visible) return
      const t = animate ? now / 1000 : 0
      const progress = mediaProgress(player)
      if (kind === 'moon') {
        Pearl.scene(canvas, t, progress, true, dark)
        canvas.dataset.progress = (100 * progress).toFixed(3)
      } else {
        const gain = player.s.muted.get() ? 0 : player.s.volume.get() / 100
        Pearl.rail(canvas, kind === 'gain' ? gain : progress, t, dark, mini)
      }
    }
    const loop = createSurfaceLoop(draw, {
      fps: 30,
      idleWhen: () => !animate || document.hidden || !visible
    })
    const refresh = () => loop.wake()
    if (kind === 'moon') Pearl.ready().then(refresh)
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; refresh() }) : null
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(refresh) : null
    io?.observe(canvas)
    ro?.observe(canvas)
    if (!io && !ro && kind !== 'moon') refresh() // no initial observer callback
    const signals = kind === 'gain' ? [player.s.muted, player.s.volume] : [player.s.elapsed, player.s.duration]
    const stops = signals.map((sig) => sig.listen(refresh))
    document.addEventListener('visibilitychange', refresh)
    return () => {
      loop.dispose()
      io?.disconnect()
      ro?.disconnect()
      stops.forEach((stop) => stop?.())
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [player, kind, mini, reduced, status, dark])
  return h('canvas', { ref, className: 'p-' + kind, 'aria-hidden': true })
}

export { mediaProgress, PearlSurface }
