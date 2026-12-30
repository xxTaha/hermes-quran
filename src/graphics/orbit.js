import { createMoonSurface, makeOrbitPlate } from './moon.js'

let orbitPlate = null
function loadOrbitPlate() {
  if (!orbitPlate) {
    const surface = createMoonSurface()
    const plate = surface && makeOrbitPlate(surface)
    if (!plate) return Promise.resolve(null)
    orbitPlate = Promise.resolve(plate)
  }
  return orbitPlate
}

// The invisible segment behind the moon is excluded from arc-length conversion.
function orbitPath() {
  const list = []
  let l = 0
  for (let i = 0; i <= 720; i++) {
    const a = -1.145 + (Math.PI + 2.29) * i / 720
    const x = 201 * Math.cos(a)
    const y = 25 * Math.sin(a)
    const p = list[i - 1]
    if (p) l += Math.hypot(x - p.x, y - p.y)
    list.push({ x, y, l })
  }
  for (const v of list) v.l /= l
  return list
}
const orbitTrack = orbitPath()

function orbitCoord(v) {
  const point = orbitTrack.find((o) => o.l >= v) || orbitTrack.at(-1)
  return {
    x: 293 + point.x * Math.cos(-0.22) - point.y * Math.sin(-0.22),
    y: 135 + point.x * Math.sin(-0.22) + point.y * Math.cos(-0.22)
  }
}
const fastCoords = Array.from({ length: 1001 }, (_, i) => orbitCoord(i / 1000))

function practiceOverlay(ctx, points) {
  const [a, b] = points
  const light = ctx.createLinearGradient(-192, 0, 192, 0)
  light.addColorStop(0, '#ffb34a')
  light.addColorStop(0.42, '#ffe7b5')
  light.addColorStop(1, '#ffeecc')
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  ctx.lineCap = 'round'
  ctx.beginPath()
  let started = false
  for (const o of orbitTrack) {
    if (o.l < a || o.l > b) continue
    if (!started) { ctx.moveTo(o.x, o.y); started = true } else ctx.lineTo(o.x, o.y)
  }
  for (const [w, alp] of [[11, 0.11], [5, 0.32], [2, 0.95]]) {
    ctx.strokeStyle = light
    ctx.lineWidth = w
    ctx.globalAlpha = alp
    ctx.stroke()
  }
  ctx.restore()
}

export { loadOrbitPlate, orbitTrack, orbitCoord, fastCoords, practiceOverlay }
