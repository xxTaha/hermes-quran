import { useEffect, useRef } from '../host.js'
import { useAtom } from '../core/state.js'
import { h, useLang, soundShade } from './shared.js'
import { Pearl } from '../graphics/pearl.js'
import { mediaProgress } from './PearlSurface.js'
import { loadOrbitPlate } from '../graphics/orbit.js'
import { paintProgress } from '../graphics/progress.js'
import { SkyPins } from './SkyPins.js'
import { useReducedMotion, createSurfaceLoop } from './motion.js'

const wrapSurah = (k) => 1 + ((k - 1) % 114 + 114) % 114

function OrbitSky({ player, pending, setPending, points, pinProps, zen = false, suspended = false }) {
  const quiet = useAtom(player.s.muted)
  const loudness = useAtom(player.s.volume)
  const black = quiet || loudness === 0
  const startAt = useRef(performance.now())
  const limits = useRef(points)
  limits.current = points
  const light = useAtom(player.s.theme) === 'light' && !zen
  const ref = useRef(null)
  const spin = useRef({ angle: 0 })
  const status = useAtom(player.s.status)
  const n = useAtom(player.s.surahNo)
  const { lang, t } = useLang(player)
  const en = lang === 'en'
  const reduce = useReducedMotion()
  const display = pending?.n || n

  const refresh = () => { ref.current?.dispatchEvent(new Event('orbit-drag')) }

  useEffect(() => {
    let active = true
    if (light) {
      Pearl.ready().then(() => { if (active) refresh() })
      return () => { active = false }
    }
    loadOrbitPlate().then((plate) => {
      if (!active || !plate) return
      const base = ref.current?.querySelector('.o-plate')
      const c = base?.getContext('2d')
      if (!c) return
      c.clearRect(0, 0, 1172, 508)
      c.drawImage(plate, 0, 94, 1172, 508, 0, 0, 1172, 508)
    })
    return () => { active = false }
  }, [light])

  useEffect(() => {
    const root = ref.current
    const el = root?.querySelector('.o-flare')
    const ctx = el?.getContext('2d')
    const plate = root?.querySelector('.o-plate')
    if (!root || !el || !ctx || !plate) return undefined
    const bar = zen ? null : root.closest('.o-player')?.querySelector('.o-wave')
    let visible = true
    const start = startAt.current
    let elapsedT = 0
    const draw = (now) => {
      if (!visible || document.hidden || suspended) return
      const x = player.audio()
      const run = !reduce && status === 'playing' && x && !x.paused && !x.seeking && x.readyState >= 2
      const p = mediaProgress(player)
      if (run) elapsedT = (now - start) / 1000
      const percent = (100 * p).toFixed(3)
      root.dataset.progress=percent
      bar?.style.setProperty('--played',percent+'%')
      const precise = !!(limits.current || pinProps?.edit || spin.current.hold)
      if (light) Pearl.scene(plate, elapsedT, p, false, false, precise)
      if (light && !precise) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, 1172, 508)
      } else {
        paintProgress(ctx, pinProps?.edit && !run ? 0 : p, elapsedT, run, spin.current.angle, spin.current.hold, limits.current)
      }
    }
    const loop = createSurfaceLoop(draw, {
      fps: 36,
      idleWhen: () => reduce || status !== 'playing' || document.hidden || !visible || suspended
    })
    const wake = () => loop.wake()
    const a = player.s.elapsed.listen(wake)
    const b = player.s.duration.listen(wake)
    const observer = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake() })
      : null
    observer?.observe(el)
    root.addEventListener('orbit-drag', wake)
    document.addEventListener('visibilitychange', wake)
    wake()
    return () => {
      observer?.disconnect()
      a?.(); b?.()
      loop.dispose()
      document.removeEventListener('visibilitychange', wake)
      root.removeEventListener('orbit-drag', wake)
    }
  }, [status, n, player, reduce, suspended, pinProps?.edit, light])

  useEffect(() => { refresh() }, [points?.[0], points?.[1]])

  function angle(e) {
    const b = ref.current?.getBoundingClientRect()
    if (!b || b.width < 1 || b.height < 1) return null
    const x = (e.clientX - b.left) * 586 / b.width - 293
    const y = (e.clientY - b.top) * 254 / b.height - 135
    if (Math.hypot(x, y) < 22) return null
    return Math.atan2((x * 0.21823 + y * 0.9759) / 0.54, x * 0.9759 - y * 0.21823)
  }
  function pickRandom() {
    const k = wrapSurah(n + 1 + Math.floor(Math.random() * 113))
    setPending({ n: k, random: true })
    if (!reduce) ref.current?.querySelector('.o-flare')?.animate?.([{ opacity: 0.42 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' })
  }
  function cancel() {
    spin.current.hold = false
    spin.current.drag = false
    setPending(null)
    refresh()
  }
  const down = (e) => {
    if (e.button !== 0 || !e.isPrimary) return
    const th = angle(e)
    if (th == null) return
    e.preventDefault()
    e.currentTarget.focus({ preventScroll: true })
    e.currentTarget.setPointerCapture(e.pointerId)
    spin.current = { angle: 0, th, base: display, dt: 0, total: 0, dist: 0, last: e.timeStamp, start: e.timeStamp, hold: true, drag: false, id: e.pointerId }
    refresh()
  }
  const move = (e) => {
    const st = spin.current
    if (!st.hold || st.id !== e.pointerId) return
    const v = angle(e)
    if (v == null) { st.th = null; return }
    if (st.th == null) { st.th = v; return }
    const d = Math.atan2(Math.sin(v - st.th), Math.cos(v - st.th))
    st.th = v
    if (Math.abs(d) > 1.65) return
    st.total += d
    st.dist += Math.abs(d)
    st.angle = st.total
    if (Math.abs(d) > 0.008) st.last = e.timeStamp
    if (!st.drag && Math.abs(st.total) < 0.15) return
    st.drag = true
    const step = Math.round(st.total / (Math.PI / 13))
    if (st.step !== step) { setPending({ n: wrapSurah(st.base + step), random: false }); st.step = step }
    refresh()
  }
  function up(e) {
    const st = spin.current
    if (!st.hold || st.id !== e.pointerId) return
    st.hold = false
    const diff = Math.abs(st.total)
    const elapsed = Math.max(26, e.timeStamp - st.start)
    if (st.drag && diff > 1.3 && diff / elapsed > 0.0056 && e.timeStamp - st.last < 115) pickRandom()
    else if (st.drag && wrapSurah(st.base + st.step) === n) setPending(null)
    else if (!st.drag && !pending) setPending({ n, random: false })
    refresh()
  }
  const key = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent?.isComposing) return
    const v = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]
    if (e.repeat && ['enter', ' ', 'r'].includes(e.key.toLowerCase())) { e.preventDefault(); return }
    if (v) setPending({ n: wrapSurah(display + v), random: false })
    else if (e.key === 'Home' || e.key === 'End') setPending({ n: e.key === 'Home' ? 1 : 114 })
    else if (e.key === 'Escape') cancel()
    else if (e.key.toLowerCase() === 'r') pickRandom()
    else if (e.key === 'Enter' || e.key === ' ') {
      if (pending) { if (n !== display) player.select(display); setPending(null) }
      else setPending({ n, random: false })
    } else return
    e.preventDefault()
    e.stopPropagation()
  }
  return h('div', { ref, className: 'o-sky', dir: 'ltr', 'data-pearl': light, 'data-practice': !!(points || pinProps?.edit), 'data-preview': !!pending, 'data-eclipse': black, style: soundShade(quiet ? 0 : loudness) },
    h('canvas', { className: 'o-plate', width: 1172, height: 508, 'aria-hidden': true }),
    h('span', { className: 's-radiance', 'aria-hidden': true }),
    h('span', { className: 's-eclipse', 'aria-hidden': true }, h('i', null)),
    h('canvas', { className: 'o-flare', width: 1172, height: 508, 'aria-hidden': true }),
    points && !zen && pinProps ? h(SkyPins, { points, ...pinProps }) : null,
    zen || pinProps?.edit ? null : h('div', {
      className: 'o-control', role: 'slider', tabIndex: 0, 'aria-label': t.dialLabel,
      'aria-valuemin': 1, 'aria-valuemax': 114, 'aria-valuenow': display, 'aria-valuetext': player.surahName(display, lang),
      onPointerDown: down, onPointerMove: move, onPointerUp: up,
      onLostPointerCapture: () => { if (spin.current.hold) cancel() }, onPointerCancel: cancel, onKeyDown: key
    }),
    zen || pinProps?.edit ? null : !pending
      ? h('span', { className: 'o-help', dir: en ? 'ltr' : 'rtl' }, t.dialHelp)
      : status === 'playing' ? h('span', { className: 'o-help', dir: en ? 'ltr' : 'rtl' }, t.playingPrefix + player.surahName(n, lang)) : null)
}

export { OrbitSky }
