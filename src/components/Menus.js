import { useState } from '../host.js'
import { RECITERS, reciterName, REPEAT_MODES, SLEEP_MODES, SPEEDS, DEFAULT_RATE } from '../core/config.js'
import { repeatLabel, sleepLabel } from '../core/catalogue.js'
import { reciterOf } from '../core/playback.js'
import { sleepCountdown } from '../core/ranges.js'
import { useAtom } from '../core/state.js'
import { h, useLang, icon, Pop, moveFocus } from './shared.js'

function ReciterPicker({ player }) {
  const id = useAtom(player.s.reciterId)
  const { lang, t } = useLang(player)
  const [open, setOpen] = useState(false)
  const r = reciterOf(id)
  const trigger = h('button', {
    type: 'button', className: 'q-pill q-reciter', 'aria-haspopup': 'listbox', 'aria-expanded': String(open),
    'aria-label': `${t.reciterChoose}: ${reciterName(r, lang, true)}`, title: t.reciterChoose, onClick: () => setOpen(!open)
  }, h('span',{className:'o-voice','aria-hidden':true},[3,8,13,6,9].map((v,i)=>h('i',{key:i,style:{height:v}}))),h('span', { className: 'q-ellipsis' }, reciterName(r, lang,true)), icon('chevron', 16))
  return h(Pop, { player, open, onOpenChange: setOpen, trigger, label: t.reciterChoose, className: 'q-reciter-pop' },
    h('div', { role: 'listbox', 'aria-label': t.reciterChoose, className: 'q-options', onKeyDown: (e) => moveFocus(e.currentTarget, '[role=option]', e) },
      RECITERS.map((x) => h('button', {
        key: x.id, type: 'button', role: 'option', 'aria-selected': String(x.id === id), className: 'q-option',
        onClick: () => { player.setReciter(x.id); setOpen(false) }
      }, h('span', { className: 'q-check' }, x.id === id ? icon('check', 16) : null), h('span', null, reciterName(x, lang, true))))),
    h('div', { className: 'q-faint q-pop-foot' }, t.riwaya))
}

function Menu({ player, label, value, options, onSelect, trigger }) {
  const [open, setOpen] = useState(false)
  return h(Pop, { player, open, onOpenChange: setOpen, trigger: trigger(open, () => setOpen(!open)), label, align: 'center', side: 'top' },
    h('div', { role: 'menu', 'aria-label': label, className: 'q-options', onKeyDown: (e) => moveFocus(e.currentTarget, '[role=menuitemradio]', e) },
      options.map(([v, text]) => h('button', {
        key: String(v), type: 'button', role: 'menuitemradio', 'aria-checked': String(v === value), className: 'q-option',
        onClick: () => { onSelect(v); setOpen(false) }
      }, h('span', { className: 'q-check' }, v === value ? icon('check', 16) : null), h('span', null, text)))))
}

// v0.4: repeat and sleep are small round recessed buttons on the deck (10 and 2 o'clock). Icon only: the full
// label is in the Tip (title) and the accessible name, so no text can wrap or overflow.
function RepeatButton({ player }) {
  const repeat = useAtom(player.s.repeat)
  const { t } = useLang(player)
  const label = `${t.repeat}: ${repeatLabel(repeat, t)}`
  return h(Menu, {
    player, label: t.repeat, value: repeat, onSelect: player.setRepeat,
    options: REPEAT_MODES.map((m) => [m, repeatLabel(m, t)]),
    trigger: (open, toggle) => h('button', {
      type: 'button', className: 'q-deck-btn q-deck-repeat', 'data-on': String(repeat !== 'off'), 'aria-haspopup': 'menu',
      'aria-expanded': String(open), 'aria-label': label, title: label, onClick: toggle
    }, icon('repeat', 16), repeat === 'one' ? h('span', { className: 'q-badge q-num', 'aria-hidden': 'true' }, '1') : null)
  })
}

function SleepButton({ player }) {
  const sleep = useAtom(player.s.sleep)
  const left = useAtom(player.s.sleepLeft)
  const { t } = useLang(player)
  const active = sleep.mode !== 'off'
  const state = !active ? t.sleepOff : sleep.mode === 'end' ? t.sleepEndShort : sleepCountdown(left)
  return h(Menu, {
    player, label: t.sleep, value: sleep.mode, onSelect: player.setSleep,
    options: SLEEP_MODES.map((m) => [m, sleepLabel(m, t)]),
    trigger: (open, toggle) => h('button', {
      type: 'button', className: 'q-deck-btn q-deck-sleep', 'data-on': String(active), 'aria-haspopup': 'menu',
      'aria-expanded': String(open), 'aria-label': `${t.sleep}: ${state}`, title: `${t.sleep}: ${state}`, onClick: toggle
    }, icon('moon', 16))
  })
}

const fmtRate = (r) => `${Number(r.toFixed(2))}×`
function SpeedButton({ player }) {
  const rate = useAtom(player.s.rate)
  const { t } = useLang(player)
  const label = `${t.speed}: ${fmtRate(rate)}`
  const cycle = (e) => {
    const dir = e?.shiftKey ? -1 : 1
    const i = SPEEDS.findIndex((s) => Math.abs(s - rate) < 0.001)
    if (i < 0) return player.setRate(DEFAULT_RATE)
    player.setRate(SPEEDS[(i + dir + SPEEDS.length) % SPEEDS.length])
  }
  return h('button', {
    type: 'button', className: 'q-pill q-speed-btn q-num', 'data-on': String(rate !== DEFAULT_RATE),
    'aria-label': label, title: label, dir: 'ltr', onClick: cycle
  }, fmtRate(rate))
}

export { ReciterPicker, RepeatButton, SleepButton, SpeedButton }
