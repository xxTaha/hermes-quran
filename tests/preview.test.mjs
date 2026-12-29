// v0.4 preview harness: generated file is fresh, self-contained, pinned, and offers the preview controls.
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { build, SDK_STUB } from '../tools/build-preview.mjs'
import { SRC } from './harness.mjs'

const output = new URL('../preview/index.html', import.meta.url)
const HTML = existsSync(output) ? readFileSync(output, 'utf8') : build()

test('preview builds deterministically and any local index.html is current', () => {
  // assert.ok, not equal: since v0.5a the file holds the full Quran text and a diff would print megabytes.
  assert.ok(HTML === build(), 'preview/index.html is stale: run node tools/build-preview.mjs')
})

test('preview: pinned React 18.3.1 from esm.sh in the import map only; plugin + SDK stub inlined; plugin has no CDN', () => {
  const map = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(HTML)[1]).imports
  assert.equal(map.react, 'https://esm.sh/react@18.3.1')
  assert.equal(map['react/jsx-runtime'], 'https://esm.sh/react@18.3.1/jsx-runtime')
  assert.equal(map['react-dom/client'], 'https://esm.sh/react-dom@18.3.1/client?external=react')
  assert.ok(Buffer.from(map['quran-plugin'].split(',')[1], 'base64').toString('utf8') === SRC, 'inlined plugin differs')
  assert.equal(Buffer.from(map['@hermes/plugin-sdk'].split(',')[1], 'base64').toString('utf8'), SDK_STUB)
  assert.doesNotMatch(SRC, /esm\.sh|unpkg|jsdelivr|cdn\./i)
})

test('preview: theme, language, width, state and bug-scenario switches are all present', () => {
  const buttons = [...HTML.matchAll(/data-group="(\w+)" data-value="([\w-]+)"/g)].map((m) => `${m[1]}:${m[2]}`)
  for (const b of ['theme:light', 'theme:dark', 'pref:auto', 'pref:light', 'pref:dark', 'lang:ar', 'lang:en', 'width:wide', 'width:narrow', 'width:360',
    'state:idle', 'state:playing', 'state:paused', 'state:buffering', 'state:error', 'state:range-ended',
    'tab:surahs', 'tab:feelings', 'tab:mushaf', 'surah:1', 'surah:2', 'surah:9', 'surah:112', 'book:open', 'book:closed', 'timings:ok', 'timings:none',
    'bk:open', 'bk:close', 'turn:next', 'turn:prev', 'motion:auto', 'motion:reduce', 'freeze:off', 'freeze:25', 'freeze:50', 'freeze:75', 'scenario:follow-2',
    'scenario:bug1-names', 'scenario:bug2-pills', 'scenario:bug3-wide', 'scenario:bug4-top', 'scenario:bug5-rows']) {
    assert.ok(buttons.includes(b), b)
  }
  assert.match(HTML, /window\.Audio = FakeAudio/)
  assert.match(HTML, /Q\.QuranPage/)
})

test('paused preview opens at the playback sample and rejects unknown state names', () => {
  const script = readFileSync(new URL('../preview/preview.src.js', import.meta.url), 'utf8')
  const values = {}
  const s = Object.fromEntries(['duration', 'elapsed', 'status'].map(k => [k, { set(v) { values[k] = v } }]))
  const apply = runInNewContext(
    script.slice(script.indexOf('const STATES ='), script.indexOf('const SCENARIOS =')) +
    script.slice(script.indexOf('function apply('), script.indexOf("document.getElementById('controls').addEventListener")) + '\napply',
    { player: { s }, ui: {}, DURATION: 1834, BOOK_ACTIONS: {}, mark() {} })
  apply('state', 'paused')
  assert.deepEqual(values, { duration: 1834, elapsed: 611, status: 'paused' })
  for (const name of ['missing', 'constructor', '__proto__']) apply('state', name)
  assert.equal(values.status, 'paused')
})

test('silent preview resets on source change, cancels pending play and emits a single natural end', async () => {
  const script = readFileSync(new URL('../preview/preview.src.js', import.meta.url), 'utf8')
  const timers = new Set()
  const schedule = fn => { timers.add(fn); return fn }
  const cancel = fn => timers.delete(fn)
  const PreviewAudio = runInNewContext(script.slice(script.indexOf('class FakeAudio'), script.indexOf('window.Audio =')) + '\nFakeAudio', {
    EventTarget, Event, DURATION: 0.5, setTimeout: schedule, setInterval: schedule, clearTimeout: cancel, clearInterval: cancel
  })
  const a = new PreviewAudio()
  const events = []
  for (const k of ['loadedmetadata','playing','pause','ended']) a.addEventListener(k, () => events.push(k))
  a.src = 'first'
  await a.play()
  a.pause()
  assert.equal(timers.size, 0)
  a.src = 'second'
  await a.play()
  const [ready] = timers
  timers.delete(ready)
  ready()
  const [next] = timers
  next()
  assert.equal(a.currentTime, .25)
  next()
  assert.deepEqual(events, ['pause','loadedmetadata','playing','pause','ended'])
  assert.ok(a.paused && a.ended && timers.size === 0)
  a.src = 'third'
  assert.equal(a.currentTime, 0)
  assert.ok(!a.ended && Number.isNaN(a.duration))
})
