import { sdk, useEffect, useRef, useState } from '../host.js'
import { SURAH_COUNT } from '../core/config.js'
import { normalizeAr, searchSurahs } from '../core/catalogue.js'
import { ayahWord, metaLine } from '../core/playback.js'
import { useAtom } from '../core/state.js'
import { h, useLang, arText, icon, moveFocus } from './shared.js'
import { PearlLevels } from './StatusChip.js'

// v0.4 (bug 3, empty lower area): the card's foot says what plays next, so the tall card carries information.
// Shown only when «continue to next surah» is on and no feeling range is queued.
function UpNext({ player }) {
  const n = useAtom(player.s.surahNo)
  const repeat = useAtom(player.s.repeat)
  const range = useAtom(player.s.range)
  useAtom(player.s.surahsEn)
  useAtom(player.s.surahs)
  const { lang, t } = useLang(player)
  if (range || repeat !== 'next' || n >= SURAH_COUNT) return h('div', { className: 'q-upnext-gap', 'aria-hidden': 'true' })
  return h('button', { type: 'button', className: 'q-upnext', onClick: player.next, title: t.next },
    h('span', { className: 'q-upnext-label q-faint' }, t.upNext),
    h('span', { className: 'q-upnext-name q-ellipsis' }, `${t.surahPrefix} ${player.surahName(n + 1, lang)}`),
    h('span', { className: 'q-num-badge q-num' }, String(n + 1)))
}

function SearchBox({ value, onChange, onKeyDown, t }) {
  const SF = sdk.SearchField
  const field = SF
    ? h(SF, { containerClassName: 'q-search-field', value, onChange, placeholder: t.searchPlaceholder, 'aria-label': t.searchLabel, ariaLabel: t.searchLabel })
    : h('input', { type: 'search', value, placeholder: t.searchPlaceholder, 'aria-label': t.searchLabel, autoComplete: 'off', spellCheck: false, onChange: (e) => onChange(e.target.value) })
  return h('div', { className: 'q-search', onKeyDown }, SF ? null : icon('search', 16), field)
}

// A surah name for a row: the current language first; in EN the Arabic name follows, smaller.
function rowName(lang, en, ar) {
  return h('span', { className: 'q-row-name' },
    h('span', { className: 'q-row-primary' }, lang === 'en' ? en : ar),
    lang === 'en' ? arText(ar, 'q-row-ar') : null)
}

function SurahList({ player }) {
  const surahs = useAtom(player.s.surahs)
  const enNames = useAtom(player.s.surahsEn)
  const current = useAtom(player.s.surahNo)
  const { lang, t, sep } = useLang(player)
  const [query, setQuery] = useState('')
  const listRef = useRef(null)
  const results = searchSurahs(surahs, query, enNames)
  const filtering = normalizeAr(query) !== ''
  const focusN = results.some((x) => x.n === current) ? current : results[0]?.n
  const nameOf = (x) => (lang === 'en' ? enNames[x.n - 1] ?? x.name : x.name)

  useEffect(() => {
    const list=listRef.current, row=list?.querySelector('[aria-selected="true"]')
    if(row&&!filtering){const r=row.getBoundingClientRect(),b=list.getBoundingClientRect();if(r.top<b.top||r.bottom>b.bottom)list.scrollTop+=r.top-b.top-(b.height-r.height)/2}
  }, [current,filtering])

  const onSearchKey = (e) => {
    if (e.key === 'Enter' && results[0]) { e.preventDefault(); player.start(results[0].n) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); listRef.current?.querySelector('[role=option]')?.focus() }
    else if (e.key === 'Escape') { e.preventDefault(); if (query) setQuery(''); else e.target?.blur?.() }
  }
  const onRowKey = (e) => {
    if (e.key === 'ArrowUp' && e.currentTarget === listRef.current?.querySelector('[role=option]')) {
      e.preventDefault(); listRef.current?.closest('.q-root')?.querySelector('.q-search input')?.focus(); return
    }
    moveFocus(listRef.current, '[role=option]', e)
  }

  return h('div', { className: 'q-panel-body' },
    h(SearchBox, { value: query, onChange: setQuery, onKeyDown: onSearchKey, t }),
    filtering && results.length ? h('div', { className: 'q-count q-faint' }, `${results.length} ${t.results}`) : null,
    results.length === 0
      ? h('div', { className: 'q-empty' },
        icon('search', 24), h('div', null, t.empty), h('div', { className: 'q-faint' }, t.emptyHint),
        h('button', { type: 'button', className: 'q-textbtn', onClick: () => setQuery('') }, t.clear))
      : h('div', { role: 'listbox', 'aria-label': t.listLabel, className: 'q-list', ref: listRef },
        results.map((x) => h('div', {
          key: x.n, role: 'option', tabIndex: x.n === focusN ? 0 : -1, 'aria-selected': String(x.n === current),
          'aria-label': `${t.surahPrefix} ${nameOf(x)}${sep}${t.number} ${x.n}${sep}${x.makki ? t.meccan : t.medinan}${sep}${x.ayahs} ${ayahWord(x.ayahs, t)}`,
          className: 'q-row', 'data-surah':x.n, onClick: () => player.start(x.n),
          onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); player.start(x.n) } else onRowKey(e) }
        },
        h('span', { className: 'q-num-badge q-num' }, String(x.n)),
        rowName(lang, nameOf(x), x.name),
        h('span', { className: 'q-row-meta q-faint' }, metaLine(x, t)), h('span',{className:'o-row-play','aria-hidden':true},icon('play',12),h(PearlLevels))))))
}

export { UpNext, SurahList }
