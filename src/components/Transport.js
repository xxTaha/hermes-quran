import { useEffect, useRef, useState } from '../host.js'
import { PREV_RESTART_S, SURAH_COUNT } from '../core/config.js'
import { fmtTime, statusText } from '../core/playback.js'
import { sleepCountdown } from '../core/ranges.js'
import { useAtom } from '../core/state.js'
import { h, useLang, icon, spinner, IconButton, soundShade } from './shared.js'
import { RepeatButton } from './Menus.js'
import { PearlSurface } from './PearlSurface.js'

// Keyboard seek shared by the deck range and the mini player: ←/→ 5 s (Shift 30 s), Home/End. Always LTR.
function seekKeys(player, elapsed, duration) {
  return (e) => {
    if (!(duration > 0)) return
    const step = e.shiftKey ? 30 : 5
    const to = { ArrowRight: elapsed + step, ArrowLeft: elapsed - step, Home: 0, End: duration }[e.key]
    if (to === undefined) return
    e.preventDefault()
    player.seek(to)
  }
}

// The mini waveform and the page read the same media element. Keep a native keyboard slider.
function SeekRow({ player, compact = false }) {
  const elapsed = useAtom(player.s.elapsed)
  const duration = useAtom(player.s.duration)
  const { t } = useLang(player)
  const known = duration > 0
  const total = known ? fmtTime(duration) : '--:--'
  return h('div', { className: `q-seek ${compact ? 'q-compact' : ''}`, dir: 'ltr' },
    h('span', { className: 'q-time q-num' }, fmtTime(elapsed)),
    h('div', { className: 'p-line' }, h(PearlSurface, { player, kind: 'wave', mini: true }),
      h('input', {
        type: 'range', min: 0, max: known ? duration : 0, step: 'any', value: Math.min(elapsed, duration || 0),
        disabled: !known, 'aria-label': t.seek, 'aria-valuetext': `${fmtTime(elapsed)} ${t.of} ${total}`,
        onKeyDown: seekKeys(player, elapsed, duration), onChange: (e) => player.seek(Number(e.target.value))
      })),
    h('span', { className: 'q-time q-num' }, total))
}

function PlayButton({ player, compact = false }) {
  const status = useAtom(player.s.status)
  const { t } = useLang(player)
  const playing = status === 'playing' || status === 'buffering'
  const label = playing ? t.pause : t.play
  return h('button', {
    type: 'button', className: `q-play ${compact ? 'q-play-sm' : 'q-play-lg'}`, 'aria-label': status === 'loading' ? t.loading : label, title: label,
    'data-state': status, onClick: player.toggle
  }, status === 'loading' ? spinner() : icon(playing ? 'pause' : 'play', compact ? 16 : 26))
}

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

// The mini volume panel lives inside the same popover, including its mute control.
function MiniVolume({ player }) {
  const muted = useAtom(player.s.muted)
  const volume = useAtom(player.s.volume)
  const { t } = useLang(player)
  const [shown, setShown] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    if (!shown) return undefined
    const close = (e) => { if (!box.current?.contains(e.target)) setShown(false) }
    const key = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setShown(false)
        box.current?.querySelector('button')?.focus({ preventScroll: true })
      }
    }
    const root = box.current?.closest('.q-mini')
    root?.addEventListener('pointerdown', close, true)
    root?.addEventListener('focusin', close, true)
    window.addEventListener('keydown', key, true)
    return () => {
      root?.removeEventListener('pointerdown', close, true)
      root?.removeEventListener('focusin', close, true)
      window.removeEventListener('keydown', key, true)
    }
  }, [shown])
  return h('div', { ref: box, className: 'p-volume' },
    h('button', {
      type: 'button', className: 'q-ibtn p-speaker', 'aria-label': t.volume, title: t.volume,
      'aria-expanded': shown, onClick: () => setShown((v) => !v)
    }, icon(muted || !volume ? 'mute' : 'volume', 20)),
    shown ? h('div', { className: 'p-panel' }, h(OrbitVolume, { player, mini: true }),
      h('span', { className: 'p-value' }, (muted ? 0 : volume) + '%')) : null)
}

// Transport has a fixed LTR direction for both languages.
function TransportRow({ player, compact = false }) {
  const n = useAtom(player.s.surahNo)
  const elapsed = useAtom(player.s.elapsed)
  const { t } = useLang(player)
  return h('div', { className: 'q-transport', dir: 'ltr' },
    compact ? h(RepeatButton, { player }) : null,
    h(IconButton, { label: t.prev, name: 'prev', className: 'q-pod-btn', onClick: player.prev, disabled: n === 1 && elapsed <= PREV_RESTART_S }),
    h(PlayButton, { player, compact }),
    h(IconButton, { label: t.next, name: 'next', className: 'q-pod-btn', onClick: player.next, disabled: n === SURAH_COUNT }),
    compact ? h(MiniVolume, { player }) : null)
}

function StatusLine({ player }) {
  const status = useAtom(player.s.status)
  const note = useAtom(player.s.note)
  const error = useAtom(player.s.error)
  const range = useAtom(player.s.range)
  const sleep = useAtom(player.s.sleep)
  const left = useAtom(player.s.sleepLeft)
  const { t } = useLang(player)
  if (status === 'error') {
    return h('div', { className: 'q-status q-error', role: 'alert', title: error ?? undefined },
      icon('alert', 16), h('span', null, t.error),
      h('button', { type: 'button', className: 'q-textbtn', onClick: player.retry }, t.retry))
  }
  const sleepPart = sleep.mode === 'off' ? null
    : h('span', { className: 'q-status-sleep q-num' }, icon('moon', 12), sleep.mode === 'end' ? t.sleepEndShort : h('span', { dir: 'ltr' }, sleepCountdown(left)))
  return h('div', { className: 'q-status', 'aria-live': 'polite', 'data-state': status },
    h('span', { className: 'q-dot', 'data-on': String(status === 'playing') }),
    h('span', null, statusText(status, note, t, range)),
    status === 'buffering' ? h('span', { className: 'q-small-spin' }, spinner()) : null,
    sleepPart)
}

export { seekKeys, SeekRow, PlayButton, OrbitVolume, TransportRow, StatusLine }
