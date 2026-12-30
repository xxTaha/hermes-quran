import { sdk } from '../host.js'
import { PAGE_PATH, reciterName } from '../core/config.js'
import { reciterOf, chipLabel, statusText } from '../core/playback.js'
import { sleepCountdown } from '../core/ranges.js'
import { useAtom } from '../core/state.js'
import { h, useLang, icon, Pop } from './shared.js'
import { SeekRow, TransportRow } from './Transport.js'
import { PearlSurface } from './PearlSurface.js'

// A small level mark follows playback without changing the host's status text.
function PearlLevels(){
  return h('span',{className:'p-eq','aria-hidden':true},h('i'),h('i'),h('i'),h('i'))
}
export function StatusChip({ player }) {
  const status = useAtom(player.s.status)
  const sleep = useAtom(player.s.sleep)
  const left = useAtom(player.s.sleepLeft)
  const reciterId = useAtom(player.s.reciterId)
  const range = useAtom(player.s.range)
  const n = useAtom(player.s.surahNo)
  useAtom(player.s.surahs)
  useAtom(player.s.surahsEn)
  const pct = useAtom(player.s.pct)
  const { lang, t } = useLang(player)
  const origin = useAtom(player.s.miniOrigin)
  const open = !!origin
  const setOpen = (next) => player.s.miniOrigin.set(next ? 'chip' : null)
  const name = player.surahName(n, lang)
  const r = reciterOf(reciterId)
  const hot = status === 'playing' || status === 'buffering'
  const sleepPart = sleep.mode === 'off' ? '' : ` · ☾ ${sleep.mode === 'end' ? t.sleepEndShort : sleepCountdown(left)}`
  const trigger = h('button', {
    type: 'button', className: 'q-chip', 'data-hot': String(hot), title: `${name} — ${reciterName(r, lang, true)}`, 'aria-label': chipLabel(status, name),
    onClick: () => setOpen(!open)
  }, status === 'error' ? icon('alert', 12) : icon('book', 12), h('span', null, chipLabel(status, name)), hot?h(PearlLevels):null)
  // The chip itself stays host-native (no palette); only its popover is a themed `.q-pop`.
  return h('span', { className: 'q-chip-root' },
    h(Pop, { player, open, keepFocus: origin === 'shortcut', onOpenChange: setOpen, trigger, label: t.region, side: 'top', align: 'center', className: 'q-mini', style: { '--q-pct': pct } },
      h('div',{className:'p-content'},
      h(PearlSurface,{player,kind:'moon',mini:true}),
      h('div',{className:'p-title'},
      h('div', { className: 'q-mini-title' }, `${t.surahPrefix} ${name}`),
      status === 'error'
        ? h('div', { className: 'q-mini-sub', role: 'alert' }, t.error, ' ', h('button', { type: 'button', className: 'q-textbtn', onClick: player.retry }, t.retry))
        : h('div', { className:'q-mini-sub q-muted', title:reciterName(r,lang,true) },
            reciterName(r,lang,true),sleepPart,
            h('span',{className:status==='buffering'||status==='loading'?'p-busy':'p-sr'},statusText(status,player.s.note.get(),t,range)))),
      h(SeekRow, { player, compact: true }),
      h(TransportRow, { player, compact: true }),
      h('button', { type: 'button', className: 'q-textbtn q-open', onClick: () => { setOpen(false); sdk.host?.navigate?.(PAGE_PATH) } }, t.open))))
}

export { PearlLevels }
