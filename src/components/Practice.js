import { useState } from '../host.js'
import { useAtom } from '../core/state.js'
import { h, useLang, toneIcon } from './shared.js'
import { PlayButton } from './Transport.js'

function StudyPanel({ player, draft, setDraft, ready, loading, retry }) {
  const { t } = useLang(player)
  const total = player.surah().ayahs
  const [error, setError] = useState(false)
  const status = useAtom(player.s.status)

  function choose(field, v) { setDraft((d) => ({ ...d, [field]: v })) }
  function step(field, v) {
    if (!Number.isInteger(v)) return
    v = Math.min(total, Math.max(1, v))
    setDraft((d) => field === 'first' ? { ...d, first: v, last: Math.max(v, d.last) } : { ...d, first: Math.min(d.first, v), last: v })
  }
  const button = (ico, label, fun, disabled = false) => h('button', { type: 'button', 'aria-label': label, className: 's-icon s-' + ico, onClick: fun, disabled }, toneIcon(ico))
  const stepper = (field, caption) => {
    const v = draft[field]
    return h('div', { className: 's-step s-' + field },
      h('label', { htmlFor: 's-input-' + field }, caption),
      h('div', { dir: 'ltr' },
        button('minus', caption + ' −', () => step(field, v - 1), v <= 1),
        h('input', {
          id: 's-input-' + field, type: 'number', 'aria-label': caption, key: v, defaultValue: v, min: 1, max: total, step: 1,
          onFocus: (e) => e.target.select(),
          onBlur: (e) => { const x = e.target.valueAsNumber; e.target.value = String(v); if (Number.isInteger(x)) step(field, x) },
          onKeyDown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur() } if (e.key === 'Escape') e.target.value = String(v) }
        }),
        button('plus', caption + ' +', () => step(field, v + 1), v >= total)))
  }
  function submit() {
    if (!player.doPractice(draft.first, draft.last, draft.rounds)) { setError(true); return }
    setDraft(null)
  }
  return h('div', { className: 's-panel', 'aria-label': t.memorizeLabel },
    h('div', { className: 's-limits' },
      stepper('first', t.firstVerse), h('span', { 'aria-hidden': true }, '—'), stepper('last', t.lastVerse)),
    h('div', { className: 's-rounds' },
      h('span', null, t.repetitions),
      h('div', { dir: 'ltr', role: 'group', 'aria-label': t.repeatCount },
        [2, 3, 5, 0].map((r) => h('button', {
          key: r, type: 'button', 'data-times': r,
          'aria-label': r ? String(r) : t.continuous, 'aria-pressed': r === draft.rounds,
          onClick: () => choose('rounds', r)
        }, String(r || '∞'))))),
    !ready || error ? h('div', { className: 's-notice', role: 'status' },
      loading ? t.loadingTimings : t.timingsUnavailable,
      loading ? null : h('button', { type: 'button', onClick: () => { setError(false); retry() } }, t.retry)) : null,
    h('div', { className: 's-commit' },
      ['playing', 'paused', 'buffering'].includes(status) ? h(PlayButton, { player, compact: true }) : null,
      h('button', { type: 'button', className: 's-start', disabled: !ready || error, onClick: submit }, toneIcon('start'), t.startLoop),
      h('button', { type: 'button', className: 's-cancel', onClick: () => setDraft(null) }, t.cancel)))
}

function loopSummary(loop, t) {
  const verses = loop.first === loop.last ? String(loop.first) : loop.first + ' – ' + loop.last
  return h('span', { className: 's-summary' },
    toneIcon('loop'),
    h('span', null, loop.last === loop.first ? t.ayahWordOne : t.ayahsWord),
    h('b', { dir: 'ltr' }, verses),
    h('span', { className: 's-turn', key: loop.pass, dir: 'ltr' }, loop.pass + ' / ' + (loop.rounds || '∞')))
}

export { StudyPanel, loopSummary }
