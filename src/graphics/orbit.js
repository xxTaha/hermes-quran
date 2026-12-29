import { createMoonSurface, makeOrbitPlate } from './moon.js'

let orbitPlate = null
function loadOrbitPlate() {
  if (!orbitPlate) {
    const surface = createMoonSurface()
    orbitPlate = Promise.resolve(surface ? makeOrbitPlate(surface) : null)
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

export { loadOrbitPlate, orbitTrack }
