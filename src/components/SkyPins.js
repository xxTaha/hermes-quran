import { useRef } from '../host.js'
import { h } from './shared.js'
import { orbitCoord, fastCoords } from '../graphics/markers.js'

function SkyPins({ points, edit, adjust, rows, first, last, total, t, duration }) {
  const ref = useRef(null)
  const a = orbitCoord(points[0])
  const b = orbitCoord(points[1])
  const close = Math.hypot(a.x - b.x, a.y - b.y) < 60

  function grab(e) {
    if (e.button !== 0 || !e.isPrimary || ref.current) return
    e.stopPropagation()
    e.preventDefault()
    // CSS hit areas may overlap at compact sizes. Resolve a shared hit by distance to visual centres.
    const pins = e.currentTarget.parentElement?.children
    if (!pins || pins.length < 2) return
    let index = 0
    let distance = Infinity
    let dx = 0
    let dy = 0
    for (let i = 0; i < 2; i++) {
      const r = pins[i].getBoundingClientRect()
      const x = e.clientX - r.left - r.width / 2
      const y = e.clientY - r.top - r.height / 2
      if (Math.abs(x) > r.width / 2 || Math.abs(y) > r.height / 2) continue
      const d = Math.hypot(x, y)
      if (d < distance) { index = i; distance = d; dx = x; dy = y }
    }
    if (!Number.isFinite(distance)) return
    pins[index].focus({ preventScroll: true })
    pins[index].setPointerCapture(e.pointerId)
    ref.current = { id: e.pointerId, index, base: index ? last : first, dx, dy, offset: close ? (index ? 21 : -21) : 0, originX: e.clientX, originY: e.clientY, moved: false }
  }

  function drag(e) {
    const state = ref.current
    if (!state || e.pointerId !== state.id || !edit || !rows?.length) return
    if (!state.moved && Math.hypot(e.clientX - state.originX, e.clientY - state.originY) < 3) return
    state.moved = true
    const index = state.index
    const box = e.currentTarget.closest('.o-sky')?.getBoundingClientRect()
    if (!box || box.width < 1 || box.height < 1) return
    const x = (e.clientX - box.left - state.dx) * 586 / box.width
    const y = (e.clientY - box.top - state.dy) * 254 / box.height - state.offset
    const end = Math.max(duration * 1000 || 0, rows.at(-1)[2], 1)
    let distance = Infinity
    let chosen = state.base
    if (!state.candidates) {
      const map = new Map()
      for (const entry of rows) {
        const j = entry[0]
        if (j < 1 || j > total || (!index && map.has(j))) continue
        const k = Math.round(Math.max(0, Math.min(1, entry[index ? 2 : 1] / end)) * 1000)
        map.set(j, fastCoords[k])
      }
      state.candidates = map
    }
    for (const [j, v] of state.candidates) {
      const score = Math.hypot(v.x - x, v.y - y)
      if (score < distance) { chosen = j; distance = score }
    }
    if (chosen !== state.base) { state.base = chosen; adjust(index, chosen) }
  }

  const pin = (point, i) => {
    const n = i ? last : first
    const dy = close ? (i ? 21 : -21) : 0
    const text = i ? t.pinLast : t.pinFirst
    const props = edit ? {
      tabIndex: 0, role: 'slider', 'aria-label': text, 'aria-valuemin': i ? first : 1, 'aria-valuemax': i ? total : last, 'aria-valuenow': n,
      onPointerDown: grab, onPointerMove: drag, onLostPointerCapture: () => { ref.current = null }, onPointerCancel: () => { ref.current = null },
      onKeyDown: (e) => {
        const val = { ArrowLeft: n - 1, ArrowRight: n + 1, ArrowUp: n + 1, ArrowDown: n - 1, Home: 1, End: total, PageUp: n + 10, PageDown: n - 10 }[e.key]
        if (Number.isFinite(val)) { e.stopPropagation(); e.preventDefault(); adjust(i, val) }
      }
    } : { 'aria-hidden': true }
    return h('span', { key: i, className:'s-pin s-pin-'+i, 'data-edit': !!edit, style:{left:100*point.x/586+'%',top:100*(point.y+dy)/254+'%'}, title: text + ' · ' + n, ...props },
      h('svg', { viewBox: '0 0 32 32', width: 30, height: 30, 'aria-hidden': true },
        h('path', { fill: '#fff8df', stroke: '#ffdea2', strokeWidth: 0.55, d: 'M16 1 Q17 14 29 16 Q17 18 16 31 Q15 18 3 16 Q15 14 16 1' }),
        h('circle', { cx: 16, cy: 16, r: 3, fill: 'white' })),
      edit ? h('b', null, String(n)) : null)
  }
  return h('div', { className: 's-pins' }, pin(a, 0), pin(b, 1))
}

export { SkyPins }
