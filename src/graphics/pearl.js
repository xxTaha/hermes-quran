import { createMoonSurface } from './moon.js'

// Pearl uses its own positive daylight colours. No inversion of the night plate.
// Both players share the procedural lunar surface and the same audio clock.
const Pearl = (() => {
  const TAU = Math.PI * 2
  const cache = {}
  const backdropCache = new Map()
  const palette = ['#96969a', '#c7c7ca', '#ccccd0', '#737377', '#ffffff']
  let src = null

  function ready() {
    if (!src) src = createMoonSurface()
    return Promise.resolve(src)
  }

  function prep(el) {
    const { width: w, height: h } = el.getBoundingClientRect()
    const d = Math.min(2.5, devicePixelRatio || 1)
    if (w < 1 || h < 1) return null
    const pw = Math.round(w * d)
    const ph = Math.round(h * d)
    if (el.width !== pw || el.height !== ph) { el.width = pw; el.height = ph }
    const c = el.getContext('2d')
    if (!c) return null
    c.setTransform(el.width / w, 0, 0, el.height / h, 0, 0)
    c.clearRect(0, 0, w, h)
    return [c, w, h]
  }

  function blend(g, stops) {
    for (const [at, col] of stops) g.addColorStop(at, col)
    return g
  }
  function seed(s) {
    return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
  }
  function circle(c, x, y, r, color, a = 1) {
    c.save()
    c.globalAlpha *= a
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, TAU)
    c.fill()
    c.restore()
  }
  function mist(c, x, y, rx, ry, col, p = 1) {
    c.save()
    c.translate(x, y)
    c.scale(rx, ry)
    c.globalAlpha *= p
    const g = blend(c.createRadialGradient(0, 0, 0, 0, 0, 1), [[0, col], [0.51, col + '76'], [1, col + '00']])
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  function glint(c, x, y, r, col, a = 1, highlight = '#ffffff') {
    c.save()
    c.globalAlpha *= a
    c.translate(x, y)
    mist(c, 0, 0, r * 2.9, r * 2.9, col, 0.32)
    mist(c, 0, 0, r * 1.35, r * 1.35, highlight, 0.86)
    c.fillStyle = highlight
    c.beginPath()
    c.moveTo(0, -r * 1.3)
    for (let i = 0; i < 4; i++) { c.quadraticCurveTo(r * 0.075, -r * 0.08, r * 1.3, 0); c.rotate(Math.PI / 2) }
    c.fill()
    circle(c, 0, 0, r * 0.18, '#ffffff')
    c.restore()
  }
  function ellipse(c, rx, ry, b, e, col, width, alpha = 1) {
    c.save()
    c.strokeStyle = col
    c.lineWidth = width
    c.globalAlpha *= alpha
    c.beginPath()
    c.ellipse(0, 0, rx, ry, 0, b, e)
    c.stroke()
    c.restore()
  }

  function globe(dark) {
    const id = 'm' + dark
    if (cache[id]) return cache[id]
    const a = document.createElement('canvas')
    a.width = a.height = 680
    const c = a.getContext('2d')
    if (!c) return null
    const r = 338
    c.translate(340, 340)
    c.beginPath()
    c.arc(0, 0, r, 0, TAU)
    c.clip()
    c.save()
    c.rotate(-0.16)
    c.filter = 'grayscale(100%) contrast(' + (dark ? 121 : 116) + '%) brightness(' + (dark ? 102 : 105) + '%)'
    c.drawImage(src, -1.121 * r, -1.123 * r, 2.24 * r, 2.24 * r)
    c.restore()
    c.fillStyle = '#99999c' + (dark ? '44' : '65')
    c.globalCompositeOperation = 'soft-light'
    c.fillRect(-r, -r, r * 2, r * 2)
    c.globalCompositeOperation = 'source-over'
    const tint = dark ? '#101012' : '#545458'
    c.fillStyle = tint + (dark ? '23' : '2c')
    c.fillRect(-r, -r, 2 * r, 2 * r)
    const gr = c.createRadialGradient(0.5 * r, -0.6 * r, 0, 0.68 * r, -0.65 * r, r * 1.98)
    c.fillStyle = blend(gr, [
      [0, palette[4] + '1d'], [0.38, tint + '00'],
      [0.58, tint + (dark ? '64' : '32')], [0.76, tint + (dark ? 'ce' : '87')], [1, tint + (dark ? 'fc' : 'd1')]
    ])
    c.fillRect(-r, -r, 2 * r, 2 * r)
    const rim = c.createRadialGradient(0, 0, r * 0.72, 0, 0, r)
    c.fillStyle = blend(rim, [[0, '#ffffff00'], [0.7, palette[4] + '08'], [0.94, palette[4] + '44'], [1, '#ffffffdf']])
    c.fillRect(-r, -r, 2 * r, 2 * r)
    cache[id] = a
    return a
  }

  // Cache static backdrop mist + background dust per surface geometry so per-frame animation stays lightweight.
  function backdrop(w, h, mini, dark, practice) {
    const key = `${Math.round(w)}|${Math.round(h)}|${mini ? 1 : 0}|${dark ? 1 : 0}|${practice ? 1 : 0}`
    if (backdropCache.has(key)) return backdropCache.get(key)
    const a = palette
    const ice = dark ? a[1] : a[0]
    const x = mini ? w * 0.209 : w * 0.5
    const y = mini ? 54 : practice ? 135 : h * 0.495
    const r = mini ? Math.min(w * 0.096, 34.6) : practice ? 83 : Math.min(w * 0.139, h * 0.347)
    const d = mini ? 1 : 1.55
    const scale = mini ? Math.min(2, devicePixelRatio || 1) : 2
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    const c = canvas.getContext('2d')
    if (!c) return null
    c.setTransform(scale, 0, 0, scale, 0, 0)
    c.translate(x, y)
    mist(c, 0, 0, mini ? w * 0.46 : w * 0.5, mini ? h * 0.48 : h * 0.5, dark ? a[0] : a[2], dark ? 0.26 : 0.67)
    mist(c, 0, 0, r * 1.55, r * 1.55, ice, dark ? 0.3 : 0.41)
    c.save()
    c.rotate(-0.2)
    mist(c, 0, 0, r * 3.1, r * 0.48, ice, dark ? 0.24 : 0.37)
    c.restore()
    const rand = seed(1489)
    const width = mini ? Math.min(w * 0.29, 105) : w * 0.44
    const hh = mini ? h * 0.341 : h * 0.41
    for (let i = 0; i < (mini ? 120 : 320); i++) {
      const px = (rand() * 2 - 1) * width * (mini ? 1.06 : 1)
      const py = (rand() * 2 - 1) * hh
      if (mini && px > w * 0.26) continue
      const z = Math.max(0, 1 - (px / width) ** 2 - (py / hh) ** 2)
      const rad = (0.2 + rand() ** 3 * 0.89) * d * 0.8
      circle(c, px, py, rad, rand() > 0.42 ? '#ffffff' : ice, z * (0.45 + rand() * 0.45))
    }
    if (backdropCache.size >= 8) backdropCache.delete(backdropCache.keys().next().value)
    backdropCache.set(key, canvas)
    return canvas
  }

  function scene(el, t, pct, mini, dark, practice = false) {
    if (!src) src = createMoonSurface()
    if (!src) return
    const s = mini ? prep(el) : [el.getContext('2d'), 586, 254]
    if (!s || !s[0]) return
    const [c, w, h] = s
    if (!mini) { c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, w, h) }
    const a = palette
    const rand = seed(2489)
    const ice = dark ? a[1] : a[0]
    const spark = dark ? a[4] : '#ffffff'
    const ink = dark ? a[1] : a[3]
    const x = mini ? w * 0.209 : w * 0.5
    const y = mini ? 54 : practice ? 135 : h * 0.495
    const r = mini ? Math.min(w * 0.096, 34.6) : practice ? 83 : Math.min(w * 0.139, h * 0.347)
    const d = mini ? 1 : 1.55
    const dy = practice ? 0 : (mini ? 0.5 : 1.35) * Math.sin(t * 0.79)

    const bg = backdrop(w, h, mini, dark, practice)
    if (bg) c.drawImage(bg, 0, 0, w, h)

    c.save()
    c.translate(x, y + dy)
    const stars = [[-2.08, -0.51, 3.8], [1.75, -0.7, 5.4], [2.52, 0.34, 3.35], [-1.42, 0.83, 3.7], [1.31, 0.69, 2.35], [-2.7, 0.19, 2.95], [0.81, -0.92, 2.52], [-1.37, -0.81, 2.35]]
    let j = 0
    for (const [px, py, q] of stars) {
      j++
      const sc = mini ? 0.89 : 1
      if (mini && (px < -2 || px > 2)) continue
      const f = 0.82 + 0.17 * Math.sin(t * 1.13 + j * 3)
      glint(c, px * r * sc, py * r * sc, q * d * f, ice, 0.87, dark ? spark : (j % 3 === 0 ? a[0] : '#ffffff'))
    }

    const rx = practice ? 201 : r * (mini ? 2 : 2.55)
    const ry = practice ? 25 : r * 0.338
    const tilt = practice ? -0.22 : -0.214

    c.save()
    c.rotate(tilt)
    for (let i = 0; i < 3; i++) {
      const f = [1, 1.046, 0.9][i]
      ellipse(c, rx * f, ry * f, Math.PI, TAU, i === 1 ? '#ffffff' : ink, i === 0 ? 1 : 0.6, [0.66, 0.92, 0.4][i])
    }
    for (let i = 0; i < (mini ? 70 : 180); i++) {
      const b = rand() * Math.PI + Math.PI
      const z = 1 + (rand() - 0.5) * 0.19
      circle(c, rx * Math.cos(b) * z, ry * Math.sin(b) * z, 0.3 + rand() * 0.7, rand() < 0.5 ? ice : '#ffffff', rand() * 0.85)
    }
    c.restore()

    const moon = globe(dark)
    if (moon) c.drawImage(moon, -r, -r, 2 * r, 2 * r)
    ellipse(c, r, r, Math.PI * 1.15, Math.PI * 1.974, '#ffffff', 0.72 * d, 0.86)
    mist(c, r * 0.61, -r * 0.756, r * 0.65, r * 0.48, spark, dark ? 0.24 : 0.4)
    glint(c, 0.663 * r, -0.748 * r, mini ? 4.7 : 8, ice, 0.93)

    c.save()
    c.rotate(tilt)
    const angle = Math.PI * (1 - pct)
    for (let i = 0; i < 4; i++) {
      const f = [1.046, 1, 0.93, 0.9][i]
      ellipse(c, rx * f, ry * f, 0, Math.PI, i === 2 ? ink : '#ffffff', i === 1 ? 1.05 : 0.56, [0.79, 0.93, 0.49, 0.82][i])
    }
    if (!practice) {
      ellipse(c, rx, ry, angle, Math.PI, ice, d * 0.95, 0.94)
      ellipse(c, rx, ry, angle, Math.PI, spark, 0.7, 0.98)
      for (let i = 0; i < (mini ? 65 : 220); i++) {
        const ang = rand() * Math.PI
        const z = 1 + (rand() - 0.5) * 0.18
        circle(c, rx * Math.cos(ang) * z, ry * Math.sin(ang) * z, 0.16 + rand() * 0.7, rand() < 0.24 ? ice : '#ffffff', 0.23 + rand() * 0.67)
      }
      c.lineCap = 'round'
      for (let i = 0; i < 20; i++) ellipse(c, rx, ry, angle, Math.min(Math.PI, angle + i * 0.018), '#fff', 1.8 * d, 0.055)
      glint(c, rx * Math.cos(angle), ry * Math.sin(angle), d * (6.9 + 0.5 * Math.sin(t * 1.3)), ice, 1)
    }
    c.restore()
    c.restore()
  }

  function rail(el, f, t, dark, mini) {
    const s = prep(el)
    if (!s) return
    const [c, w, h] = s
    const accent = dark ? '#e0e0e3' : '#444447'
    const light = dark ? '#161618' : '#fcfcfc'
    const muted = dark ? '#b9b9bd' : '#838387'
    const X = 4 + (w - 8) * f
    const Y = h * 0.5
    c.lineCap = 'round'
    if (el.classList.contains('p-wave')) {
      const n = Math.ceil((w - 10) / (mini ? 4.05 : 5.25))
      const random = seed(57)
      for (let i = 0; i < n; ++i) {
        const x = 5 + i * (w - 10) / Math.max(1, n - 1)
        const on = x <= X
        const fluct = 0.32 + Math.pow(0.5 + 0.5 * Math.sin(i * 0.65), 1.85) * 0.45 + 0.23 * Math.cos(0.235 * i)
        let sz = (mini ? 10 : 14) * (0.2 + 0.8 * fluct) * (0.48 + random() * 0.8)
        if (Math.abs(x - X) < 32) sz *= 1 + 0.11 * Math.cos(i * 0.64 + t * 2)
        c.strokeStyle = on ? accent : muted + (dark ? '75' : '89')
        c.lineWidth = mini ? 1.9 : 2.5
        c.beginPath()
        c.moveTo(x, Y - sz)
        c.lineTo(x, Y + sz)
        c.stroke()
      }
      c.strokeStyle = accent
      c.lineWidth = 1.5
      c.beginPath()
      c.moveTo(X, Y - h * 0.351)
      c.lineTo(X, Y + h * 0.351)
      c.stroke()
      circle(c, X, Y - h * 0.351, 2.6, accent)
      return
    }
    const colors = dark
      ? { rail1: '#1b1b1e', rail2: '#939396', rail3: '#535356', line: '#e7e7ea2e', light }
      : { rail1: '#c8c8cc', rail2: '#ffffff', rail3: '#e0e0e3', line: '#44444825', light }
    const rad = h * 0.5
    c.save()
    c.beginPath()
    c.roundRect(0, 0, w, h, rad)
    c.clip()
    const bg = c.createLinearGradient(0, 0, 0, h)
    c.fillStyle = blend(bg, [[0, colors.rail1], [1, colors.rail3]])
    c.fillRect(0, 0, w, h)
    const v = Math.min(h * 0.4, 11)
    const y = (px) => 0.66 * h + Math.pow((px / w - 0.5) * 2, 2) * h * 0.41
    const x = Math.max(v, Math.min(w - v, 1 + (w - 2) * f))
    mist(c, x, h / 2, w * 0.42, h * 0.98, colors.rail2, 0.82)
    c.beginPath()
    c.moveTo(0, y(0))
    c.quadraticCurveTo(w * 0.5, 0.25 * h, w, y(w))
    c.lineTo(w, h)
    c.lineTo(0, h)
    c.closePath()
    c.fillStyle = colors.light + 'a3'
    c.fill()
    c.strokeStyle = dark ? '#ffffffcc' : muted
    c.lineWidth = 0.9
    c.stroke()
    const rd = seed(436)
    for (let i = 0; i < w * 0.37; i++) {
      const px = rd() * w
      circle(c, px, rd() * y(px), 0.22 + rd() * 0.58, '#ffffff', 0.24 + rd() * 0.67)
    }
    for (let i = 0; i < 4; i++) {
      const x1 = (0.12 + 0.27 * i) * w
      glint(c, x1, 0.19 * h + rd() * 0.27 * h, 2.4, colors.rail2, 0.75 + 0.21 * Math.cos(t * 1.78 + i))
    }
    const b = h * 0.5
    c.strokeStyle = dark ? '#ffffff65' : accent + '4a'
    c.lineWidth = 1.4
    c.beginPath()
    c.moveTo(v, b)
    c.lineTo(w - v, b)
    c.stroke()
    c.strokeStyle = dark ? '#ffffff' : accent
    c.lineWidth = 1.8
    c.beginPath()
    c.moveTo(v, b)
    c.lineTo(x, b)
    c.stroke()
    mist(c, x, b, h, h * 0.73, colors.rail2, 0.99)
    circle(c, x, b, h * 0.298, accent)
    circle(c, x, b, h * 0.232, light)
    circle(c, x, b, h * 0.134, accent)
    c.restore()
    c.beginPath()
    c.roundRect(0.5, 0.5, w - 1, h - 1, rad)
    c.strokeStyle = colors.line
    c.lineWidth = 1
    c.stroke()
  }

  return { scene, ready, rail }
})()

export { Pearl }
