import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FakeAudio, loadPlugin, makeCtx, nodes, tick } from './harness.mjs'

async function mount(t) {
  FakeAudio.all = []
  const sdk = { KEYBINDS_AREA: 'keybinds', Popover: 'Popover', PopoverTrigger: 'Trigger', PopoverContent: 'Content' }
  const plugin = (await loadPlugin({ sdk })).default
  const ctx = makeCtx()
  plugin.register(ctx)
  t.after(() => ctx.disposers.forEach(fn => fn()))
  const keys = ctx.regs.filter(r => r.area === 'keybinds').map(r => r.data)
  const chip = () => ctx.regs.find(r => r.area === 'statusBar.right').render()
  const props = type => nodes(chip()).find(n => n.type === type).props
  return { keys, props }
}

test('Hermes shortcuts are namespaced and use the same audio as the chip', async t => {
  const { keys, props } = await mount(t)
  assert.deepEqual(keys.map(k => [k.id, k.defaults]), [
    ['quran.playPause', ['mod+shift+p']], ['quran.miniPlayer', ['mod+shift+o']]
  ])
  const toggle = keys[0].run
  toggle()
  await tick()
  const audio = FakeAudio.all[0]
  audio.fire('playing')
  assert.equal(props('button')['data-hot'], 'true')
  toggle()
  assert.equal(audio.paused, true)
  toggle()
  await tick()
  assert.equal(audio.paused, false)
  assert.equal(FakeAudio.all.length, 1)
  assert.equal(props('Popover').open, false)
})

test('mini shortcut leaves composer focus alone, toggles with the chip and never starts audio', async t => {
  const { keys, props } = await mount(t)
  const toggle = keys[1].run
  let prevented = 0, focused = 0
  const event = { preventDefault() { prevented++ }, target: { focus() { focused++ }, contains: () => false } }
  toggle()
  assert.equal(props('Popover').open, true)
  props('Content').onOpenAutoFocus(event)
  assert.equal(focused, 0)
  document.activeElement = { tagName: 'TEXTAREA' }
  toggle()
  assert.equal(props('Popover').open, false)
  props('Content').onCloseAutoFocus(event)
  assert.equal(prevented, 2)
  props('button').onClick()
  props('Content').onOpenAutoFocus(event)
  assert.equal(focused, 1)
  toggle()
  assert.equal(props('Popover').open, false)
  assert.equal(FakeAudio.all.length, 0)
})
