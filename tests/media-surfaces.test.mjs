import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadPlugin, makeCtx, SRC, tick } from './harness.mjs'

function mediaHost(t) {
  const handlers = new Map()
  const session = {
    metadata: null, playbackState: 'none',
    setActionHandler(name, fn) { if (fn) handlers.set(name, fn); else handlers.delete(name) }
  }
  for (const [obj, key, value] of [
    [navigator, 'mediaSession', session],
    [globalThis, 'MediaMetadata', class { constructor(meta) { Object.assign(this, meta) } }]
  ]) {
    const old = Object.getOwnPropertyDescriptor(obj, key)
    Object.defineProperty(obj, key, { configurable: true, value })
    t.after(() => old ? Object.defineProperty(obj, key, old) : delete obj[key])
  }
  return { session, handlers }
}

test('mount, selection and unload leave another media session untouched', async t => {
  const { session, handlers } = mediaHost(t)
  const play = () => {}
  session.metadata = { title: 'Radio' }
  session.playbackState = 'playing'
  handlers.set('play', play)
  const player = (await loadPlugin()).createPlayer(makeCtx())
  player.select(112)
  player.dispose()
  assert.equal(handlers.get('play'), play)
  assert.equal(session.metadata.title, 'Radio')
  assert.equal(session.playbackState, 'playing')
})

test('media keys activate on real playback, resume from pause and release on unload', async t => {
  const { session, handlers } = mediaHost(t)
  const player = (await loadPlugin()).createPlayer(makeCtx())
  t.after(() => player.dispose())
  player.start(112)
  await tick()
  assert.equal(handlers.size, 0)
  player.audio().fire('playing')
  assert.equal(session.metadata.album, 'Quran')
  assert.equal(session.playbackState, 'playing')
  handlers.get('pause')()
  assert.equal(session.playbackState, 'paused')
  handlers.get('play')()
  await tick()
  assert.equal(player.audio().paused, false)
  player.dispose()
  assert.equal(handlers.size, 0)
  assert.equal(session.metadata, null)
  assert.equal(session.playbackState, 'none')
})

test('a later owner keeps its media keys, playback state and metadata after Quran unload', async t => {
  const { session, handlers } = mediaHost(t)
  const player = (await loadPlugin()).createPlayer(makeCtx())
  player.start(2)
  await tick()
  player.audio().fire('playing')
  const oldPause = handlers.get('pause')
  const other = { title: 'Other audio' }
  const play = () => {}
  session.metadata = other
  handlers.set('play', play)
  oldPause()
  const before = player.s.status.get()
  player.dispose()
  assert.equal(handlers.get('play'), play)
  assert.equal(session.metadata, other)
  assert.equal(session.playbackState, 'playing')
  assert.equal(before, 'playing')
})

test('retry a missing moon surface and a failed plate, cache only the successful plate', async () => {
  // Replace only the drawing primitives to exercise the shipped cache in isolation.
  const mod = await loadPlugin({ source: SRC + `
    let surfaces = 0, plates = 0
    createMoonSurface = () => ++surfaces > 1 ? {} : null
    makeOrbitPlate = () => ++plates > 1 ? { ready: true } : null
    export { loadOrbitPlate, surfaces, plates }
  ` })
  assert.equal(await mod.loadOrbitPlate(), null)
  assert.equal(await mod.loadOrbitPlate(), null)
  const plate = await mod.loadOrbitPlate()
  assert.ok(plate?.ready)
  assert.equal(await mod.loadOrbitPlate(), plate)
  assert.equal(mod.plates, 2)
  assert.equal(mod.surfaces, 3)
})

test('wave and volume rails paint on first mount with neither observer available', async () => {
  const stops = []
  const sdk = {
    testEffect: fn => stops.push(fn()),
    testRef: () => ({ current: {} })
  }
  const mod = await loadPlugin({ sdk, source: SRC + `
    const IntersectionObserver = undefined, ResizeObserver = undefined
    let paints = 0
    Pearl.rail = () => { paints++ }
    createSurfaceLoop = draw => ({ wake: () => draw(0), dispose() {} })
    export { PearlSurface, paints }
  ` })
  document.addEventListener = document.removeEventListener = () => {}
  const player = mod.createPlayer(makeCtx())
  try {
    for (const kind of ['wave', 'gain']) mod.PearlSurface({ player, kind, mini: true })
    assert.equal(mod.paints, 2)
  } finally {
    stops.forEach(stop => stop?.())
    player.dispose()
  }
})
