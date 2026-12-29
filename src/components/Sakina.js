import { useEffect, useRef, useState } from '../host.js'
import { reciterName } from '../core/config.js'
import { reciterOf } from '../core/playback.js'
import { useAtom } from '../core/state.js'
import { h, useLang, toneIcon } from './shared.js'
import { TransportRow, StatusLine } from './Transport.js'
import { OrbitSky } from './OrbitSky.js'
import { OrbitVolume } from './Volume.js'
import { useReducedMotion } from './motion.js'

// Layers are drawn once at the window's native resolution. Only their transforms animate.
function StillSky() {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const redraw = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width < 1 || rect.height < 1) return
      const pixel = Math.min(1.7, devicePixelRatio || 1)
      el.width = Math.floor(rect.width * pixel)
      el.height = Math.floor(rect.height * pixel)
      const w = el.width
      const ht = el.height
      const ctx = el.getContext('2d')
      if (!ctx) return
      let seed = 147
      const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
      const gau = () => rand() + rand() + rand() + rand() - 2
      function dot(x, y, r, c, a) { ctx.fillStyle = c; ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill() }
      function halo(x, y, r, col, a) {
        const gr = ctx.createRadialGradient(x, y, 0, x, y, r)
        gr.addColorStop(0, col)
        gr.addColorStop(0.25, col + '52')
        gr.addColorStop(1, col + '00')
        ctx.globalAlpha = a
        ctx.fillStyle = gr
        ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
      }
      ctx.fillStyle = '#030406'
      ctx.fillRect(0, 0, w, ht)
      halo(w * 0.54, ht * 0.46, w * 0.7, '#465067', 0.22)
      ctx.globalCompositeOperation = 'screen'
      for (let i = 0; i < 96; i++) {
        const x = rand() * w
        const y = ht * (0.85 - 0.76 * x / w + 0.072 * Math.sin(x / w * 7) + 0.13 * gau())
        halo(x, y, (20 + rand() * 110) * pixel, rand() > 0.51 ? '#c3d6fd' : '#a7a5a2', 0.045 * rand())
      }
      for (let i = 0; i < 2400; i++) {
        const x = rand() * w
        const y = i < 700 ? rand() * ht : ht * (0.85 - 0.76 * x / w + 0.072 * Math.sin(7 * x / w) + 0.124 * gau())
        const s = rand()
        const c = rand() < 0.16 ? '#ffdab0' : rand() < 0.5 ? '#c0d8ff' : '#ffffff'
        dot(x, y, pixel * (0.28 + Math.pow(s, 7) * 0.9), c, 0.14 + rand() ** 3 * 0.68)
      }
      for (const [u, v, r] of [[0.17, 0.23, 8], [0.72, 0.19, 7], [0.81, 0.68, 9], [0.285, 0.76, 9], [0.93, 0.36, 5], [0.37, 0.11, 4], [0.083, 0.69, 4], [0.68, 0.855, 5], [0.56, 0.72, 3]]) {
        const x = u * w
        const y = v * ht
        const z = r * pixel
        halo(x, y, z * 4, '#c7ddff', 0.25)
        halo(x, y, z * 1.1, '#fffefe', 0.62)
        ctx.save()
        ctx.translate(x, y)
        for (let j = 0; j < 2; j++) {
          ctx.rotate(Math.PI / 2)
          ctx.beginPath()
          ctx.moveTo(-z, 0)
          ctx.quadraticCurveTo(0, -z * 0.12, z, 0)
          ctx.quadraticCurveTo(0, z * 0.12, -z, 0)
          ctx.fillStyle = '#ffffff'
          ctx.globalAlpha = 0.88
          ctx.fill()
        }
        ctx.restore()
      }
    }
    let timer = 0
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(redraw, 100) }) : null
    redraw()
    observer?.observe(el)
    return () => { clearTimeout(timer); observer?.disconnect() }
  }, [])
  return h('canvas', { className: 's-universe', ref, 'aria-hidden': true })
}

function Sakina({ player, exit, points }) {
  const ref = useRef(null)
  const timer = useRef(null)
  const delay = useRef(null)
  const { lang, t, dir } = useLang(player)
  const en = lang === 'en'
  const status = useAtom(player.s.status)
  const n = useAtom(player.s.surahNo)
  const reciter = useAtom(player.s.reciterId)
  const practice = useAtom(player.s.practice)
  const reduced = useReducedMotion()
  const [hidden, hide] = useState(false)
  const [out, leave] = useState(false)

  const show = () => {
    clearTimeout(timer.current)
    hide(false)
    if (status === 'playing') {
      timer.current = setTimeout(() => {
        if (!ref.current?.querySelector(':is(input,button):is(:focus-visible,:active)')) hide(true)
      }, 2400)
    }
  }
  function close() {
    if (out) return
    if (reduced) { exit(); return }
    leave(true)
    delay.current = setTimeout(exit, 380)
  }
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal?.()
    el?.focus?.({ preventScroll: true })
    return () => { clearTimeout(timer.current); clearTimeout(delay.current); if (el?.open) el.close?.() }
  }, [])
  useEffect(() => { show(); return () => clearTimeout(timer.current) }, [status, n])

  const key = (e) => {
    e.stopPropagation()
    if (e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent?.isComposing) return
    if (e.key === 'Escape') { e.preventDefault(); return close() }
    show()
    if (e.target.closest('button,input') && !hidden && e.key.length !== 1) return
    if (e.target.closest('button,input') && !hidden && e.key === ' ') return
    if (e.repeat && ['k', 'm', ' '].includes(e.key.toLowerCase())) { e.preventDefault(); return }
    if (e.key === ' ' || e.key.toLowerCase() === 'k') { e.preventDefault(); player.toggle() }
    if (e.key.toLowerCase() === 'm') { e.preventDefault(); player.toggleMute() }
  }
  return h('dialog', {
    className: 's-room', ref, 'data-hide': hidden, 'data-leave': out, dir, lang, 'aria-label': t.sakina,
    onCancel: (e) => { e.preventDefault(); close() },
    onPointerMove: show, onPointerDown: show, onPointerUp: show, onPointerCancel: show, onKeyDown: key
  },
  h(StillSky, {}),
  h('div', { className: 's-filmgrain', 'aria-hidden': true }),
  h('div', { className: 's-center' }, h(OrbitSky, { player, zen: true, points })),
  h('div', { className: 's-room-top s-chrome' },
    h('div', { className: 's-caption' }, toneIcon('quiet'), t.sakina),
    h('button', { className: 's-exit', type: 'button', onClick: close, 'aria-label': t.sakinaExit }, toneIcon('close'))),
  h('div', { className: 's-room-bottom s-chrome' },
    h('h2', null, en ? player.surahName(n, lang) : `${t.surahPrefix} ${player.surahName(n, lang)}`),
    h('div', { className: 's-reader' }, reciterName(reciterOf(reciter), lang, true), practice ? h('b', { dir: 'ltr' }, practice.pass + ' / ' + (practice.rounds || '∞')) : null),
    h('div', { className: 's-hush', dir: 'ltr' }, h(TransportRow, { player }), h(OrbitVolume, { player, zen: true })),
    status === 'error' || status === 'buffering' ? h(StatusLine, { player }) : null))
}

export { Sakina }
