import { useAtom } from '../core/state.js'
import { h, useLang, IconButton, soundShade } from './shared.js'
import { PearlSurface } from './PearlSurface.js'

function OrbitVolume({ player, mini = false, zen = false }) {
  const volume = useAtom(player.s.volume)
  const muted = useAtom(player.s.muted)
  const { t } = useLang(player)
  const value = muted ? 0 : volume
  return h('div', { className: 'o-audio', dir: 'ltr' },
    h(IconButton, { label: muted || volume === 0 ? t.unmute : t.mute, name: muted || !volume ? 'mute' : 'volume', pressed: muted || volume === 0, onClick: player.toggleMute }),
    h('div', { className: 'o-horizon', style: soundShade(value), 'data-shade': value > 63 ? 'sunrise' : 'silver' },
      h('div', { className: 'o-strip' }, h('i', { className: 's-rays' }), h('i', { className: 'o-arc' }), h('i', { className: 'o-sun' })),
      zen ? null : h(PearlSurface, { player, kind: 'gain', mini }),
      h('input', { type: 'range', min: 0, max: 100, step: 1, value, 'aria-label': t.volume, 'aria-valuetext': value + '%', onChange: (e) => player.setVolume(+e.target.value) }),
      h('output', { 'aria-hidden': true }, value + '%')))
}

export { OrbitVolume }
