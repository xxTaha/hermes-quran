import { useEffect, useRef, useState } from '../host.js'
import { fill } from '../data/locales.js'
import { metaLine } from '../core/playback.js'
import { rangeLabel } from '../core/ranges.js'
import { useAtom } from '../core/state.js'
import { ayahAt } from '../core/timings.js'
import { validVerseMap, practicePoints } from '../core/practice.js'
import { h, useLang, arText, toneIcon } from './shared.js'
import { ReciterPicker, RepeatButton, SleepButton, SpeedButton } from './Menus.js'
import { TransportRow, StatusLine } from './Transport.js'
import { OrbitSky } from './OrbitSky.js'
import { OrbitWave } from './Waveform.js'
import { OrbitVolume } from './Volume.js'
import { Sakina } from './Sakina.js'
import { StudyPanel, loopSummary } from './Practice.js'
import { UpNext } from './SurahList.js'

function NowPlayingCard({ player }) {
  const n = useAtom(player.s.surahNo)
  const status = useAtom(player.s.status)
  const range = useAtom(player.s.range)
  useAtom(player.s.surahs)
  useAtom(player.s.surahsEn)
  const { lang, t } = useLang(player)
  const en = lang === 'en'
  const [pending, setPending] = useState(null)
  const block = useRef(null)
  const zenFocus = useRef(null)
  const studyFocus = useRef(null)
  const [quiet, setQuiet] = useState(false)
  const [draft, setDraft] = useState(null)
  const reciter = useAtom(player.s.reciterId)
  const timing = useAtom(player.s.timings)
  const loop = useAtom(player.s.practice)
  const duration = useAtom(player.s.duration)
  const total = player.surah().ayahs
  const dates = timing.key === reciter + '|' + n ? timing.rows : null
  const ready = validVerseMap(dates, total)
  const loading = timing.key !== reciter + '|' + n || timing.state === 'loading'
  const chosen = draft || loop
  const points = chosen && ready ? practicePoints(dates, chosen.first, chosen.last, duration) : null
  const adjust = (i, v) => setDraft((d) => !d ? null : i ? { ...d, last: Math.min(total, Math.max(d.first, v)) } : { ...d, first: Math.max(1, Math.min(v, d.last)) })
  // The sky belongs to the editor even before the two timing handles are ready.
  const pins = points ? { first: chosen.first, last: chosen.last, edit: !!draft, adjust, rows: dates, duration, total, t } : draft ? { edit: true } : null

  useEffect(() => setDraft(null), [n, reciter])
  useEffect(() => {
    if (!draft) return undefined
    const stop = (e) => { if (e.key === 'Escape') { e.preventDefault(); setDraft(null); studyFocus.current?.focus({ preventScroll: true }) } }
    document.addEventListener('keydown', stop)
    return () => document.removeEventListener('keydown', stop)
  }, [!!draft])

  function begin() {
    if (draft) { setDraft(null); return }
    setPending(null)
    const now = Math.min(total, Math.max(1, ayahAt(dates, player.s.elapsed.get() * 1000)))
    const first = loop?.first ?? (status === 'ended' ? 1 : now)
    setDraft({ first, last: loop?.last ?? Math.min(total, first + 1), rounds: loop?.rounds ?? 2 })
    void player.loadTimings()
  }
  function zenExit() {
    setQuiet(false)
    requestAnimationFrame(() => zenFocus.current?.focus({ preventScroll: true }))
  }
  function retry() { void player.loadTimings({ force: true }) }

  useEffect(() => setPending(null), [n])
  useEffect(() => {
    if (!pending) return undefined
    const close = (e) => { if (e.key === 'Escape') { setPending(null); block.current?.querySelector('.o-control')?.focus({ preventScroll: true }) } }
    const outside = (e) => { if (!block.current?.contains(e.target)) setPending(null) }
    document.addEventListener('keydown', close)
    document.addEventListener('pointerdown', outside, true)
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', outside, true) }
  }, [!!pending])

  const v = pending?.n || n
  const sur = player.s.surahs.get()[v - 1] || player.surah()
  function accept() {
    if (v !== n) player.select(v)
    setPending(null)
    block.current?.querySelector('.o-control')?.focus({ preventScroll: true })
  }
  return h('section', { className: 'o-player', 'aria-labelledby': 'q-surah-title', 'data-state': status },
    h('div', { className: 'o-body' },
      h('div', { className: 's-toolbar' },
        h('button', { ref: zenFocus, type: 'button', className: 's-sakina', onClick: () => { setDraft(null); setPending(null); setQuiet(true) } }, toneIcon('quiet'), t.sakina),
        h('span', { 'aria-hidden': true }),
        h('button', { ref: studyFocus, type: 'button', className: 's-hifz', 'aria-expanded': !!draft, 'data-running': !!loop, onClick: begin }, toneIcon('loop'), t.memorize)),
      h('div', { className: 'o-top', ref: block },
        h(OrbitSky, { player, pending, setPending, points, pinProps: pins, suspended: quiet }),
        h('div', { className: 'o-info' },
          h('h2', { className: 'q-title', id: 'q-surah-title', key: v }, en ? player.surahName(v, lang) : `${t.surahPrefix} ${player.surahName(v, lang)}`),
          draft ? null : h('div', { className: 'o-meta' },
            pending ? h('span', { className: 'o-pending' }, pending.random ? t.shuffled : t.preview) : null,
            en ? arText(sur.name, 'o-native') : null,
            h('span', null, fill(t.surahNoBadge, { n: v })), h('span', null, metaLine(sur, t))),
          draft ? h(StudyPanel, { player, draft, setDraft, ready, loading, retry }) : pending ? h('div', { className: 'o-approval' },
            h('button', { type: 'button', className: 'o-confirm', onClick: accept }, t.selectSurah),
            h('button', { type: 'button', className: 'o-cancel', onClick: () => setPending(null) }, t.cancel))
            : h(ReciterPicker, { player }))),
      range && !range.whole ? h('div', { className: 'q-range q-muted' }, rangeLabel(range, t)) : null,
      range?.fallback ? h('div', { className: 'q-hint', role: 'status' }, t.fromStart) : null,
      !draft && loop ? h('div', { className: 's-playing', role: 'status' }, loopSummary(loop, t), h('button', { type: 'button', className: 's-stop-loop', onClick: player.endPractice }, toneIcon('stop'), t.endLoop)) : null,
      draft && !['error', 'loading', 'buffering'].includes(status) ? null : h('div', { className: 'o-message' }, h(StatusLine, { player })),
      !draft ? h(OrbitWave, { player }) : null,
      draft ? null : h('div', { className: 'o-controls', dir: 'ltr' }, h(RepeatButton, { player }), h(TransportRow, { player }), h(SleepButton, { player })),
      draft ? null : h('div', { className: 'o-foot' }, loop ? h('div', null) : h(UpNext, { player }), h('div', { className: 'o-foot-tools' }, h(SpeedButton, { player }), h(OrbitVolume, { player }))),
      quiet ? h(Sakina, { player, exit: zenExit, points }) : null))
}

export { NowPlayingCard }
