// Procedural lunar albedo + dark-mode orbital plate (100% original Canvas art, zero external image assets).
let moonSurfaceCache = null

function createMoonSurface() {
  if (moonSurfaceCache) return moonSurfaceCache
  if (typeof document === 'undefined') return null
  const size = 512
  const half = size / 2
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  let seed = 0x51a7c0de
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)

  // Tileable 2D value-noise grid for smooth fBm highlands and mare edges.
  const G = 64
  const grid = new Float32Array(G * G)
  for (let i = 0; i < grid.length; i++) grid[i] = rand()
  const fade = (t) => t * t * (3 - 2 * t)
  const noise = (x, y) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const xf = fade(x - xi)
    const yf = fade(y - yi)
    const x0 = ((xi % G) + G) % G
    const y0 = ((yi % G) + G) % G
    const x1 = (x0 + 1) % G
    const y1 = (y0 + 1) % G
    const a = grid[y0 * G + x0]
    const b = grid[y0 * G + x1]
    const c = grid[y1 * G + x0]
    const d = grid[y1 * G + x1]
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf
  }
  const fbm = (x, y) => (
    noise(x, y) * 0.52 +
    noise(x * 2.03 + 11.7, y * 2.03 + 3.1) * 0.26 +
    noise(x * 4.11 + 27.3, y * 4.11 + 19.4) * 0.14 +
    noise(x * 8.17 + 5.9, y * 8.17 + 41.2) * 0.08
  )

  // Broad lunar basalt basins (normalized sphere coords: cx, cy, rx, ry, rot, depth).
  const maria = [
    [-0.26, -0.22, 0.34, 0.28, -0.25, 0.34],
    [0.16, -0.28, 0.24, 0.20, 0.18, 0.30],
    [0.34, -0.05, 0.25, 0.22, -0.15, 0.28],
    [0.56, -0.18, 0.12, 0.11, 0.10, 0.31],
    [-0.48, 0.04, 0.26, 0.36, 0.22, 0.27],
    [-0.14, 0.22, 0.23, 0.18, -0.10, 0.21],
    [0.42, 0.20, 0.18, 0.15, 0.30, 0.22]
  ]

  // Deterministic crater list (cx, cy, radius, depth, rimBoost).
  const craters = [
    [-0.18, 0.52, 0.085, 0.11, 0.18],
    [-0.31, -0.02, 0.072, 0.10, 0.14],
    [0.24, 0.36, 0.064, 0.09, 0.12],
    [0.05, -0.08, 0.058, 0.09, 0.11],
    [-0.08, -0.44, 0.055, 0.08, 0.10],
    [0.46, 0.04, 0.052, 0.09, 0.10]
  ]
  for (let i = 0; i < 64; i++) {
    const a = rand() * Math.PI * 2
    const rad = Math.sqrt(rand()) * 0.9
    const cr = 0.012 + Math.pow(rand(), 2.2) * 0.045
    craters.push([Math.cos(a) * rad, Math.sin(a) * rad, cr, 0.05 + rand() * 0.07, 0.05 + rand() * 0.08])
  }

  const img = ctx.createImageData(size, size)
  const data = img.data
  const invR = 1 / (half * 0.92)
  for (let py = 0; py < size; py++) {
    const ny = (py - half) * invR
    const ny2 = ny * ny
    for (let px = 0; px < size; px++) {
      const nx = (px - half) * invR
      const r2 = nx * nx + ny2
      const idx = (py * size + px) * 4
      // Project onto sphere so surface features foreshorten naturally near the rim.
      const clamped = Math.min(0.995, r2)
      const nz = Math.sqrt(1 - clamped)
      const sx = nx / (0.62 + 0.38 * nz)
      const sy = ny / (0.62 + 0.38 * nz)

      const n = fbm(sx * 3.1 + 12.4, sy * 3.1 + 7.8)
      const fine = noise(sx * 19.5 + 3.2, sy * 19.5 + 14.1)
      let lum = 0.64 + (n - 0.5) * 0.34 + (fine - 0.5) * 0.09

      // Subtract smooth mare basins with noisy coastlines.
      const warp = (n - 0.5) * 0.18
      for (let m = 0; m < maria.length; m++) {
        const [cx, cy, rx, ry, rot, depth] = maria[m]
        const dx = sx - cx + warp
        const dy = sy - cy - warp * 0.7
        const c = Math.cos(rot)
        const s = Math.sin(rot)
        const u = (dx * c - dy * s) / rx
        const v = (dx * s + dy * c) / ry
        const d2 = u * u + v * v
        if (d2 < 1.9) lum -= depth * Math.exp(-d2 * 1.65)
      }

      // Subtle ray glow around the prominent southern highland crater.
      const rdx = sx + 0.18
      const rdy = sy - 0.52
      const rd = Math.hypot(rdx, rdy)
      if (rd > 0.05 && rd < 0.72) {
        const ang = Math.atan2(rdy, rdx)
        const ray = Math.pow(Math.max(0, Math.cos(ang * 7 + 0.4) * Math.cos(ang * 3 - 0.8)), 4)
        lum += ray * (1 - rd / 0.72) * 0.14
      }

      // Craters: dark bowl + directional sunlit rim highlight (upper-right key light).
      for (let k = 0; k < craters.length; k++) {
        const [cx, cy, cr, depth, rim] = craters[k]
        const dx = sx - cx
        const dy = sy - cy
        if (Math.abs(dx) > cr * 1.45 || Math.abs(dy) > cr * 1.45) continue
        const dist = Math.hypot(dx, dy) / cr
        if (dist >= 1.45) continue
        if (dist < 0.88) {
          const bowl = (1 - (dist / 0.88) ** 2) * depth
          const shade = ((dx * 0.65 - dy * 0.76) / cr) * depth * 0.55
          lum -= bowl - shade
        } else {
          const ring = Math.exp(-(((dist - 1.02) / 0.18) ** 2))
          const lit = 0.55 + 0.45 * ((dx * 0.65 - dy * 0.76) / (cr * Math.max(0.5, dist)))
          lum += ring * rim * Math.max(0.2, lit)
        }
      }

      // Subtle spherical limb darkening baked into the albedo for natural depth.
      lum *= 0.84 + 0.18 * Math.pow(nz, 0.45)
      const val = Math.max(24, Math.min(242, Math.round(lum * 255)))
      data[idx] = val
      data[idx + 1] = val
      data[idx + 2] = Math.min(248, val + 3)
      data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  moonSurfaceCache = canvas
  return canvas
}

function makeOrbitPlate(img) {
  const c = document.createElement('canvas')
  const h = 450
  c.width = 586 * 2
  c.height = h * 2
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.scale(2, 2)
  let seed = 2345
  const R = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const { PI } = Math
  const T = 2 * PI
  const col = (hex) => '#' + hex
  function fill(v, x = 0, y = 0, w = 586, ht = h) { ctx.fillStyle = v; ctx.fillRect(x, y, w, ht) }
  function linear(x, y, w, ht, ss) {
    const g = ctx.createLinearGradient(x, y, w, ht)
    for (const [p, hx] of ss) g.addColorStop(p, col(hx))
    return g
  }
  function glow(x, y, r, clr, o = 1) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, col(clr))
    g.addColorStop(0.33, col(clr + '59'))
    g.addColorStop(1, col(clr + '00'))
    ctx.globalAlpha = o
    fill(g, x - r, y - r, 2 * r, 2 * r)
    ctx.globalAlpha = 1
  }
  function dot(x, y, r, clr) { ctx.fillStyle = col(clr); ctx.beginPath(); ctx.arc(x, y, r, 0, T); ctx.fill() }
  function star(x, y, r = 12, clr = 'ffffff', a = 1) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    glow(x, y, r * 2.7, clr, 0.21 * a)
    glow(x, y, r * 0.92, clr, 0.46 * a)
    ctx.globalAlpha = a
    ctx.translate(x, y)
    for (const len of [r * 0.9, r]) {
      ctx.rotate(PI / 2)
      ctx.fillStyle = linear(-len, 0, len, 0, [[0, clr + '00'], [0.46, clr], [0.54, clr], [1, clr + '00']])
      ctx.beginPath()
      ctx.moveTo(-len, 0)
      ctx.quadraticCurveTo(-0.06 * len, -0.04 * len, 0, -len * 0.13)
      ctx.quadraticCurveTo(0.065 * len, -0.04 * len, len, 0)
      ctx.quadraticCurveTo(0.07 * len, 0.04 * len, 0, 0.13 * len)
      ctx.quadraticCurveTo(-0.065 * len, 0.04 * len, -len, 0)
      ctx.fill()
    }
    dot(0, 0, r * 0.099, 'ffffff')
    ctx.restore()
  }
  function stars(n, ymax = h) {
    for (let i = 0; i < n; i++) {
      const x = R() * 586
      const y = R() * ymax
      const v = R()
      ctx.globalAlpha = R() ** 2 * 0.79 + 0.16
      dot(x, y, 0.23 + 0.88 * v ** 9, 'ebf0fc')
    }
    ctx.globalAlpha = 1
  }
  function halo(x, y, r, w = 1) {
    const g = ctx.createLinearGradient(x - r, y - r * 0.6, x + r * 0.6, y - r)
    const clr = 'fcfcff'
    g.addColorStop(0, col(clr + '04'))
    g.addColorStop(0.6, col(clr + '55'))
    g.addColorStop(1, col(clr + 'ed'))
    ctx.strokeStyle = g
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.arc(x, y, r, 0, T)
    ctx.stroke()
  }
  function world(x, y, r) {
    ctx.save()
    ctx.translate(x, y)
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, T)
    ctx.clip()
    ctx.rotate(-0.16)
    ctx.filter = 'grayscale(100%) contrast(123%) brightness(98%)'
    ctx.drawImage(img, -1.121 * r, -1.123 * r, 2.24 * r, 2.24 * r)
    ctx.filter = 'none'
    ctx.globalCompositeOperation = 'color'
    ctx.globalAlpha = 0.28
    fill(col('c0d0e6'), -r, -r, 2 * r, 2 * r)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    const g = ctx.createRadialGradient(r * 0.76, -r * 0.63, 0, r * 0.45, -r * 0.54, r * 1.55)
    const tone = '02040a'
    for (const [a, b] of [[0, '00'], [0.27, '08'], [0.5, '51'], [0.63, 'c0'], [0.78, 'e7'], [0.95, 'fa'], [1, 'f6']]) {
      g.addColorStop(a, col(tone + b))
    }
    fill(g, -r, -r, 2 * r, 2 * r)
    const edge = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
    edge.addColorStop(0.88, '#ffffff00')
    edge.addColorStop(0.987, '#fffffe3a')
    edge.addColorStop(1, '#ffffffff')
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = 0.78
    fill(edge, -r, -r, r * 2, r * 2)
    ctx.restore()
    halo(x, y, r - 0.25, 1)
  }
  function orbit(x, y, rx, ry, tilt, front, clr, active) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(tilt)
    const g = ctx.createLinearGradient(-rx, 0, rx, 0)
    const alpha = front ? ['24', '75', 'f5', 'ae', '48'] : ['27', '4b', '21', '72', '48']
    for (let k = 0; k < 5; k++) g.addColorStop(k / 4, col(clr + alpha[k]))
    ctx.strokeStyle = g
    ctx.lineWidth = active && front ? 0.9 : 0.48
    ctx.beginPath()
    ctx.ellipse(0, 0, rx, ry, 0, front ? 0 : PI, front ? PI : T)
    ctx.stroke()
    for (let i = 0; i < (active ? 460 : 57); i++) {
      const a = R() * PI + (front ? 0 : PI)
      const xx = rx * Math.cos(a)
      const yy = ry * Math.sin(a)
      ctx.globalAlpha = 0.12 + 0.7 * R()
      dot(xx + (R() - 0.5) * (active ? 4 : 1), yy + (R() - 0.5) * (active ? 3 : 1), 0.18 + 0.58 * R() ** 4, clr)
    }
    ctx.globalAlpha = 1
    ctx.restore()
  }
  function field(x0, y0, angle, clr = 'cad8fc') {
    ctx.save()
    ctx.translate(x0, y0)
    ctx.rotate(angle)
    ctx.globalCompositeOperation = 'screen'
    for (let i = 0; i < 3200; i++) {
      const x = R() * 700 - 350
      const y = (R() + R() + R() + R() - 2) * 29 + 6 * Math.sin(x / 55)
      ctx.globalAlpha = 0.08 + R() * 0.38
      dot(x, y, 0.04 + R() ** 3 * 0.62, clr)
    }
    ctx.globalAlpha = 1
    for (let i = 0; i < 50; i++) glow(R() * 660 - 330, R() * 40 - 20, 21 + R() * 33, clr, R() * 0.044)
    ctx.restore()
  }
  fill(linear(0, 0, 0, h, [[0, '0b0c10'], [0.5, '10121a'], [1, '0a0b0f']]))
  glow(320, 149, 202, 'bac7dd', 0.16)
  field(278, 217, -0.23, 'c7cfe0')
  stars(950)
  for (const p of [[81, 137, 9], [479, 111, 12], [113, 259, 8], [523, 250, 6], [171, 87, 4], [207, 279, 5], [423, 199, 5]]) star(...p)
  const x = 293
  const y = 182
  const r = 83
  for (let i = 0; i < 3; i++) orbit(x, y, [201, 210, 177][i], [25, 28, 21][i], -0.22, false, 'c9d5ea', i === 0)
  glow(333, 113, 120, 'dde5fa', 0.26)
  glow(336, 118, 65, 'e6eeff', 0.53)
  world(x, y, r)
  for (let i = 0; i < 3; i++) orbit(x, y, [201, 210, 177][i], [25, 28, 21][i], -0.22, true, 'e0edff', i === 0)
  star(344, 117, 16)
  fill(linear(0, 241, 0, 395, [[0, '0a0b0f00'], [0.4, '0a0b0fbe'], [1, '0a0b0f']]))
  return c
}

export { createMoonSurface, makeOrbitPlate }
