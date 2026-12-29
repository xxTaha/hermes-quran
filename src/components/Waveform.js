import { useEffect, useRef } from '../host.js'
import { fill } from '../data/locales.js'
import { fmtTime } from '../core/playback.js'
import { useAtom } from '../core/state.js'
import { ayahAt } from '../core/timings.js'
import { h, useLang } from './shared.js'
import { seekKeys } from './Transport.js'
import { PearlSurface } from './PearlSurface.js'

function OrbitWave({ player }) {
  const elapsed = useAtom(player.s.elapsed)
  const duration = useAtom(player.s.duration)
  const data = useAtom(player.s.timings)
  const reciter = useAtom(player.s.reciterId)
  const n = useAtom(player.s.surahNo)
  const { lang, t } = useLang(player)
  const known = duration > 0
  useEffect(() => { if (known) void player.loadTimings() }, [n, known, reciter, player])
  const cycle = useAtom(player.s.practice)
  const current = known && data.key === reciter + '|' + n ? ayahAt(data.rows, elapsed * 1000) : -1
  const ayah = cycle ? Math.max(cycle.first, Math.min(cycle.last, current)) : current
  const a = fmtTime(elapsed)
  const b = known ? fmtTime(duration) : '–:––'
  const bars = useRef(null)
  if (!bars.current) bars.current=Array.from({length:104},(_,i)=>h('i',{key:i,style:{height:(4+17*Math.abs(Math.sin(i*12.911+4)**3)*(.35+Math.abs(Math.cos(i*.21))*.67)+4*Math.abs(Math.sin(i*1.35)))+'px'}}))
  return h('div', { className: 'o-meter', dir: 'ltr' },
    h('span', { className: 'o-time' }, a),
    h('div', { className: 'o-wave' },
      h('div', { className: 'o-bars', 'aria-hidden': true }, bars.current),
      h('div', { className: 'o-bars o-on', 'aria-hidden': true }, bars.current),
      h('i', { className: 'o-pin', hidden: !known }),
      h(PearlSurface, { player, kind: 'wave' }),
      h('input', {
        type: 'range', min: 0, max: known ? duration : 1, step: 0.01,
        value: known ? Math.min(elapsed, duration) : 0, disabled: !known,
        'aria-label': t.seek, 'aria-valuetext': a + ' ' + t.of + ' ' + b,
        onKeyDown: seekKeys(player, elapsed, duration),
        onChange: (e) => player.seek(Number(e.target.value))
      })),
    h('span', { className: 'o-time' }, b),
    ayah > 0 ? h('span', { className: 'o-verse', dir: lang === 'ar' ? 'rtl' : 'ltr' }, fill(t.verseBadge, { n: ayah })) : null)
}

export { OrbitWave }
