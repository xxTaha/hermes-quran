import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fire, loadPlugin, makeCtx, tick } from './harness.mjs'

async function play(player, surah) {
  player.start(surah)
  await tick()
  const audio = player.audio()
  audio.meta(60)
  audio.fire('playing')
  return audio
}

for (const pick of [false, true]) {
  test('natural pause before ended keeps repeat and sleep in sync for ' + (pick ? 'a pick' : 'a surah'), async t => {
    const ctx = makeCtx()
    const player = (await loadPlugin()).createPlayer(ctx)
    t.after(() => player.dispose())
    player.setRepeat('one')
    if (pick) {
      await player.playPick({ surah: 112, whole: true })
      await tick()
      player.audio().fire('playing')
    } else await play(player, 112)
    const audio = player.audio()
    player.setSleep(15)
    // Chromium dispatches pause at the natural boundary before ended.
    audio.ended = true
    audio.pause()
    audio.fire('ended')
    audio.fire('playing')
    assert.equal(audio.plays, 2)
    assert.equal(player.s.status.get(), 'playing')
    player.s.sleep.set({ mode: 15, deadline: Date.now() - 1 })
    fire(ctx, 1000)
    assert.equal(player.s.note.get(), 'sleepFired')
    assert.equal(audio.paused, true)
    assert.equal(player.s.status.get(), 'paused')
  })
}

test('starting practice on a paused recording pauses the other window', async t => {
  const P = await loadPlugin()
  // Deliver messages synchronously so the assertion never depends on a sleep.
  const peers = new Set()
  class Channel {
    constructor(name) { this.name = name; peers.add(this) }
    postMessage(data) {
      for (const other of peers) {
        if (other !== this && other.name === this.name) other.onmessage?.({ data })
      }
    }
    close() { peers.delete(this) }
  }
  const original = globalThis.BroadcastChannel
  globalThis.BroadcastChannel = Channel
  t.after(() => { globalThis.BroadcastChannel = original })
  const a = P.createPlayer(makeCtx())
  const b = P.createPlayer(makeCtx())
  t.after(() => { a.dispose(); b.dispose() })
  const first = await play(a, 112)
  const second = await play(b, 1)
  assert.equal(first.paused, true)
  a.s.timings.set({
    key: a.s.reciterId.get() + '|112', state: 'ok',
    rows: [1, 2, 3, 4].map(n => [n, (n - 1) * 3000, n * 3000])
  })
  assert.equal(a.doPractice(1, 2, 3), true)
  first.fire('playing')
  assert.equal(a.s.status.get(), 'playing')
  assert.equal(second.paused, true)
  assert.equal(b.s.status.get(), 'paused')
})

for (const state of ['playing', 'paused', 'legacy']) {
  test('resume follows the recording after a reciter switch from ' + state, async t => {
    const P = await loadPlugin()
    const ctx = makeCtx({ 'local.surah': 112, 'local.pos': { surah: 112, time: 25 } })
    const p = P.createPlayer(ctx)
    assert.equal(p.s.elapsed.get(), 25)
    if (state !== 'legacy') {
      const audio = await play(p, 112)
      audio.currentTime = 25
      audio.fire('timeupdate')
      if (state === 'paused') p.toggle()
    }
    p.setReciter('maher-muaiqly/r1')
    await tick()
    p.dispose()
    const restored = P.createPlayer(ctx)
    t.after(() => restored.dispose())
    assert.equal(restored.s.reciterId.get(), 'maher-muaiqly/r1')
    assert.equal(restored.s.elapsed.get(), 0)
    restored.select(1)
    restored.select(112)
    assert.equal(restored.s.elapsed.get(), 0)
    const next = await play(restored, 112)
    next.currentTime = 12
    restored.toggle()
    const same = P.createPlayer(ctx)
    t.after(() => same.dispose())
    assert.equal(same.s.elapsed.get(), 12)
    assert.equal(same.audio(), null)
  })
}
