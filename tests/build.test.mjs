import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { buildPlugin, generated, modules, output } from '../tools/build-plugin.mjs'
import { STUBS, loadPlugin, makeCtx, text, tick } from './harness.mjs'

const root = new URL('../src/', import.meta.url)

test('the installable file exactly matches a build of every source module', () => {
  const sources = readdirSync(root, { recursive: true })
    .filter(name => name.endsWith('.js')).map(name => name.replaceAll('\\', '/').slice(0, -3))
  assert.deepEqual(modules.filter(id => !id.startsWith('quran:')).sort(), sources.sort())
  assert.equal(new Set(modules).size, modules.length)
  assert.ok(readFileSync(output).equals(Buffer.from(buildPlugin())), 'Run node tools/build-plugin.mjs')
})

// Load the entry through Node's ESM linker as well. A flat bundle could hide a
// broken import or a module accidentally left out of the application graph.
function sourceHooks(loaded) {
  const hosts = new Set(['react', 'react/jsx-runtime', '@hermes/plugin-sdk'])
  const code = source => ({ shortCircuit: true, format: 'module', source })
  return registerHooks({
    resolve(id, context, next) {
      if (hosts.has(id)) return { shortCircuit: true, url: 'quran:stubs' }
      if (id.startsWith('quran:')) return { shortCircuit: true, url: id }
      return next(id, context)
    },
    load(url, context, next) {
      if (url === 'quran:stubs') {
        return code(STUBS + '\nexport { jsx, jsxs, useState, useEffect, useRef, useSyncExternalStore }')
      }
      if (url.startsWith('quran:')) {
        loaded.add(url)
        const body = generated(url)
        if (url === 'quran:text') {
          const helper = new URL('mushaf/encoding.js', root)
          return code("import { lazySurahs } from '" + helper + "'\n" + body)
        }
        return code(body)
      }
      if (url.startsWith(root.href)) {
        if (url.endsWith('.css')) {
          const css = readFileSync(new URL(url), 'utf8').replaceAll('\r\n', '\n')
          return code('export default ' + JSON.stringify('\n' + css))
        }
        loaded.add(url.slice(root.href.length, -3))
      }
      return next(url, context)
    }
  })
}

async function exercise(plugin) {
  const ctx = makeCtx()
  plugin.register(ctx)
  try {
    const route = ctx.regs.find(r => r.area === 'routes')
    const page = route.render()
    const player = page.__props.player
    const arabic = text(page)
    player.setLang('en')
    player.start(112)
    await tick()
    player.audio().fire('playing')
    return {
      registrations: ctx.regs.map(({ id, area, data }) => ({ id, area, data })),
      arabic, english: text(route.render()), audio: player.audio().src,
      css: document.head.nodes[0].textContent
    }
  } finally {
    for (const dispose of ctx.disposers) dispose()
    assert.equal(document.head.nodes.length, 0)
  }
}

test('native modules and the bundle agree on styles, registration, rendering and playback', async () => {
  const bundle = await loadPlugin()
  const loaded = new Set()
  const hooks = sourceHooks(loaded)
  try {
    const entry = await import('../src/index.js')
    assert.deepEqual([...loaded].sort(), [...modules].sort())
    const { verifyText } = await import('../src/mushaf/text.js')
    assert.equal(await verifyText(), 'text')
    const actual = await exercise(entry.default)
    const expected = await exercise(bundle.default)
    assert.match(actual.audio, /\/112\.mp3$/)
    assert.notEqual(actual.arabic, actual.english)
    assert.ok(actual.css.length > 0 && actual.css === expected.css, 'CSS must match exactly')
    assert.deepEqual(actual, expected)
  } finally {
    hooks.deregister()
  }
})
