import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FakeAudio, loadPlugin, makeCtx, nodes, SRC, tick } from './harness.mjs'

const byClass = (root, cls) => nodes(root).find(n => n.props?.className?.split(' ').includes(cls))
const range = root => nodes(root).find(n => n.props?.type === 'range')

async function mount(theme='light') {
  FakeAudio.all = []
  const plugin = await loadPlugin({sdk:{SearchField:'SearchField',Popover:'Popover',PopoverTrigger:'PopoverTrigger',PopoverContent:'PopoverContent'}})
  const ctx = makeCtx({'local.surah':74,'local.theme':theme})
  plugin.default.register(ctx)
  const render = area => ctx.regs.find(r => r.area === area).render()
  return {mini:()=>byClass(render('statusBar.right'),'q-mini'),page:()=>render('routes')}
}

for (const theme of ['dark','light']) {
  test('Pearl mini uses the effective '+theme+' palette, a decorative moon and one accessible timeline', async () => {
    const {mini}=await mount(theme)
    const pop=mini()
    assert.equal(pop.props['data-q-theme'],theme)
    assert.equal(byClass(pop,'p-moon').props['aria-hidden'],true)
    assert.equal(byClass(pop,'p-wave').props['aria-hidden'],true)
    assert.equal(byClass(pop,'q-seek').props.dir,'ltr')
    assert.equal(byClass(pop,'q-transport').props.dir,'ltr')
    assert.ok(byClass(pop,'q-deck-repeat').props['aria-label'])
    assert.ok(byClass(pop,'p-speaker').props['aria-label'])
    assert.ok(byClass(pop,'q-open'))
    assert.equal(nodes(pop).filter(n=>n.props?.type==='range').length,1)
    assert.equal(range(pop).props.disabled,true)
  })
}

test('Both transports use one audio element and preserve a fractional seek through pause',async()=>{
  const {mini,page}=await mount()
  byClass(mini(),'q-play-sm').props.onClick()
  await tick()
  const a=FakeAudio.all.at(-1)
  a.meta(14.053878)
  a.fire('playing')
  const s=range(mini()).props
  assert.equal(s.max,14.053878)
  assert.equal(s.disabled,false)
  s.onChange({target:{value:'4.6'}})
  assert.equal(a.currentTime,4.6)
  assert.equal(range(byClass(page(),'o-meter')).props.value,4.6)
  byClass(page(),'q-play-lg').props.onClick()
  await tick()
  assert.equal(a.paused,true)
  assert.equal(byClass(mini(),'q-play-sm').props['data-state'],'paused')
  range(mini()).props.onKeyDown({key:'ArrowRight',preventDefault(){}})
  assert.equal(a.currentTime,9.6)
  assert.equal(FakeAudio.all.length,1)
})

test('Pearl does not invert night art and respects reduced motion',async()=>{
  const day=await mount('light')
  assert.equal(byClass(day.page(),'o-sky').props['data-pearl'],true)
  const night=await mount('dark')
  assert.equal(byClass(night.page(),'o-sky').props['data-pearl'],false)
  assert.doesNotMatch(SRC,/invert\(1\) hue-rotate\(185deg\)/)
  assert.match(SRC,/@media\(prefers-reduced-motion:no-preference\)\{\s*\.p-eq i\{animation:pearl-level/)
  assert.match(SRC,/const animate=!reduced && status==='playing'/)
})

test('Search and mini use plugin classes and inherited popover colours', async () => {
  const {page, mini} = await mount()
  const field = nodes(byClass(page(), 'q-search')).find(n => n.type === 'SearchField')
  assert.equal(field.props.containerClassName, 'q-search-field')
  assert.equal(typeof field.props.onChange, 'function')
  assert.equal(mini().props['data-q-theme'], 'light')
  assert.ok(SRC.includes('.q-search .q-search-field{opacity:1!important;flex:1;gap:10px}'))
  assert.ok(SRC.includes('--popover-surface:var(--p-paper)'))
  assert.ok(SRC.includes('--ui-stroke-secondary:var(--p-line)'))
  assert.ok(!SRC.includes('[data-slot='))
})
