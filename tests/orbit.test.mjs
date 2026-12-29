import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FakeAudio, fire, loadPlugin, makeCtx, okFetch, tick } from './harness.mjs'

const verses = [[1,2468,4590],[2,4960,6712],[3,7160,9474],[4,9850,14048]]

function pending() {
  let resolve, reject
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail })
  return { promise, resolve, reject }
}

async function setup(fetchImpl) {
  FakeAudio.all = []
  const P = await loadPlugin({ fetchImpl })
  const ctx = makeCtx({ 'local.surah': 112, 'local.reciter': 'abdulrahman-sudais/r1' })
  const player = P.createPlayer(ctx)
  const s = player.s
  const map = (rows = verses) => s.timings.set({ key: s.reciterId.get() + '|112', state: 'ok', rows })
  return { player, s, ctx, map }
}

function expire({ player, ctx }) {
  player.setSleep(15)
  const now = Date.now
  try {
    Date.now = () => now() + 901000
    fire(ctx, 1000)
  } finally { Date.now = now }
}

test('sleep during a pending URL lookup cancels it, even if the server still responds', async () => {
  const { promise, resolve } = pending()
  const env = await setup(async (...args) => { await promise; return okFetch()(...args) })
  const { player, s } = env
  player.start(112, 3)
  expire(env)
  resolve()
  await tick()
  assert.equal(s.status.get(), 'paused')
  assert.equal(s.note.get(), 'sleepFired')
  assert.equal(player.audio(), null)
  player.toggle()
  await tick()
  const a = player.audio()
  a.meta(14.05)
  a.fire('playing')
  assert.equal(a.plays, 1)
  assert.equal(a.currentTime, 3)
})

test('paused media errors cannot restart playback or lose the resume position', async () => {
  const { player, ctx, s } = await setup()
  player.toggle()
  await tick()
  const a = player.audio()
  a.meta(14.05)
  a.fire('playing')
  player.seek(5)
  player.toggle()
  a.error = { code: 2 }
  a.fire('error')
  fire(ctx, 2000)
  await tick()
  assert.equal(a.plays, 1)
  assert.equal(s.status.get(), 'paused')
  player.toggle()
  await tick()
  a.meta(14.05)
  assert.equal(a.plays, 2)
  assert.equal(a.currentTime, 5)
})

test('a late rejection from a watchdog timeout does not consume the one retry', async () => {
  const { promise, reject } = pending()
  let calls = 0
  const { player, ctx, s } = await setup((...args) => ++calls === 1 ? promise : okFetch()(...args))
  player.toggle()
  fire(ctx, 15000)
  reject(new Error('aborted'))
  await tick()
  fire(ctx, 2000)
  await tick()
  assert.equal(calls, 2)
  player.audio().fire('playing')
  assert.equal(s.status.get(), 'playing')
})

test('an older timing request cannot replace a newer result after A to B to A', async () => {
  const { promise, resolve } = pending()
  let calls = 0
  const { player, s } = await setup(async () => ++calls === 1 ? promise :
    { ok: true, json: async () => ({ data: { ayahs: verses } }) })
  const old = player.loadTimings()
  player.select(113)
  await player.loadTimings()
  player.select(112)
  await player.loadTimings()
  resolve({ ok: false, status: 404 })
  await old
  assert.equal(s.timings.get().state, 'ok')
  assert.deepEqual(s.timings.get().rows, verses)
})

test('a failed or incomplete map never starts an unrestricted recitation', async () => {
  const { player, map } = await setup()
  for (const rows of [null, verses.slice(0, 3), [[2,100,500],[1,600,860],...verses.slice(2)],
    [[1,100,5200],...verses.slice(1)], [[1,0,Infinity],...verses.slice(1)]]) {
    map(rows)
    assert.equal(player.doPractice(1, 2, 2), false)
  }
  await tick()
  assert.equal(player.audio(), null)
})

test('stale ended event after seeking cannot advance or cancel practice', async () => {
  const { player, s, map } = await setup()
  map()
  assert.ok(player.doPractice(1, 2, 2))
  await tick()
  const a = player.audio()
  a.meta(14.05)
  a.fire('playing')
  player.seek(3)
  a.dispatchEvent(new Event('ended'))
  assert.equal(s.practice.get().pass, 1)
  const { startMs, endMs } = s.practice.get()
  assert.ok(startMs > 0 && startMs <= 2468 && endMs >= 6712 && endMs < 7160)
  a.currentTime = endMs / 1000
  a.fire('timeupdate')
  assert.equal(a.currentTime, startMs / 1000)
  assert.equal(s.practice.get().pass, 2)
  a.currentTime = endMs / 1000
  a.fire('timeupdate')
  assert.equal(s.practice.get(), null)
  assert.equal(s.status.get(), 'paused')
  assert.equal(a.paused, true)
  assert.equal(s.repeat.get(), 'next')
})

test('natural end of final ayah repeats exactly twice without selecting the next surah', async () => {
  const { player, s, map } = await setup()
  map()
  assert.ok(player.doPractice(4, 4, 2))
  await tick()
  const a = player.audio()
  a.meta(14.05)
  for (let i = 1; i <= 2; i++) {
    a.fire('playing')
    assert.equal(s.practice.get().pass, i)
    a.currentTime = a.duration
    a.fire('pause')
    a.fire('ended')
  }
  assert.equal(a.plays, 2)
  assert.equal(s.status.get(), 'ended')
  assert.equal(s.surahNo.get(), 112)
  assert.equal(s.practice.get(), null)
  assert.equal(s.pct.get(), 100)
})

test('seeking out of continuous practice cancels both the loop and the pending boundary', async () => {
  const { player, ctx, s, map } = await setup()
  map()
  assert.ok(player.doPractice(1, 2, 0))
  await tick()
  const a = player.audio()
  a.meta(14.05)
  a.fire('playing')
  player.seek(10)
  fire(ctx, 700)
  a.fire('timeupdate')
  assert.equal(s.practice.get(), null)
  assert.equal(s.status.get(), 'playing')
  assert.equal(a.currentTime, 10)
})

test('cancelling and resuming a load retains the selected verses and number of passes', async () => {
  const { promise, resolve } = pending()
  const env = await setup(async (...args) => { await promise; return okFetch()(...args) })
  const { player, s, map } = env
  map()
  assert.ok(player.doPractice(2, 3, 5))
  const selection = s.practice.get()
  expire(env)
  resolve()
  await tick()
  assert.equal(player.audio(), null)
  player.toggle()
  await tick()
  const a = player.audio()
  a.meta(14.05)
  a.fire('playing')
  assert.deepEqual(s.practice.get(), selection)
  assert.equal(a.currentTime, selection.startMs / 1000)
  assert.equal(a.plays, 1)
})

test('old media updates after a source switch cannot reset the new position or start playback', async () => {
  const { player, s } = await setup()
  player.toggle()
  await tick()
  const a = player.audio()
  a.meta(14.05)
  a.fire('playing')
  player.start(113, 9)
  a.currentTime = 0
  a.fire('timeupdate')
  a.dispatchEvent(new Event('playing'))
  a.dispatchEvent(new Event('error'))
  assert.equal(s.elapsed.get(), 9)
  assert.equal(s.status.get(), 'loading')
  assert.equal(s.error.get(), null)
  await tick()
  a.meta(20)
  a.fire('playing')
  assert.equal(a.currentTime, 9)
  assert.match(a.src, /113\.mp3$/)
})

test('timings past a known recording end and invalid loop parameters never hijack play', async () => {
  const { player, s, map } = await setup()
  map()
  player.toggle()
  await tick()
  const a = player.audio()
  a.meta(8)
  a.fire('playing')
  for (const range of [[4,4,0],[0,2,2],[1,5,3],[2,1,2],[1,1,4],[1.5,2,5]]) {
    assert.equal(player.doPractice(...range), false)
  }
  assert.equal(s.practice.get(), null)
  assert.equal(a.plays, 1)
  assert.equal(s.status.get(), 'playing')
})

test('page playback shortcuts ignore key repeats, modified keys, composition and input fields', async () => {
  const P = await loadPlugin()
  const player = P.createPlayer(makeCtx())
  const handler = P.QuranPage({ player }).props.onKeyDown
  const send = (key, props = {}) => handler({ key, preventDefault() {}, ...props })
  for (const props of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }, { defaultPrevented: true },
    { nativeEvent: { isComposing: true } }, { target: { closest: () => true } }, { repeat: true }]) {
    send('m', props)
    send('k', props)
    send(' ', props)
    assert.equal(player.s.muted.get(), false)
    assert.equal(player.s.status.get(), 'idle')
  }
  send('m')
  send('m', { repeat: true })
  assert.equal(player.s.muted.get(), true)
  let focused = false
  send('f', { metaKey: true, currentTarget: { querySelector: () => ({ focus() { focused = true } }) } })
  assert.ok(focused)
})
