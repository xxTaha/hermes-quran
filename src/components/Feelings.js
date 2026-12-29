import { useEffect, useRef } from '../host.js'
import { DEFAULT_LANG, validLang } from '../core/preferences.js'
import { FEELINGS } from 'quran:feelings'
import { cleanPick, samePick, rangeLabel, basisLabel, feelingText, picksOf } from '../core/ranges.js'
import { useAtom, feelingUi } from '../core/state.js'
import { h, useLang, arText, moveFocus, ExternalLink } from './shared.js'

// ---- v0.3 «بحسب الشعور» ----------------------------------------
// Motifs: 40px outline, 1.5 stroke, no fill, currentColor. Abstract shapes only (no creatures, faces, emoji).
const MOTIFS = {
  arcs: 'M13 27a10 10 0 0 1 14 0M8 21a17 17 0 0 1 24 0', // two widening arcs
  crescent: 'M25 7a14 14 0 1 0 8 23 11 11 0 1 1-8-23z', // thin crescent
  star8: 'M12 12h16v16H12zM20 8.7 31.3 20 20 31.3 8.7 20z', // 8-point star outline
  circles: 'M20 6a14 14 0 1 0 0 28 14 14 0 1 0 0-28zM20 13a7 7 0 1 0 0 14 7 7 0 1 0 0-14z', // concentric circles
  rays: 'M10 28a10 10 0 0 1 20 0zM20 8v6M10.5 12.5l3.5 3.5M29.5 12.5 26 16M5 24h4M31 24h4', // half circle with rays
  arch: 'M11 34V21c0-6 4-11 9-15 5 4 9 9 9 15v13', // pointed arch
  lines: 'M8 14h24M8 20h24M8 26h24', // three level lines
  wave: 'M5 20c2.5-7 5-7 7.5 0s5 6 7.5 0c1.5-3.5 3-3.5 5-1.5M27 20h8', // a wave settling into a level line
  compass: 'M20 5l3.5 11.5L35 20l-11.5 3.5L20 35l-3.5-11.5L5 20l11.5-3.5z', // 4-point compass star
  dot: 'M20 7a13 13 0 1 0 0 26 13 13 0 1 0 0-26zM20 18.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3z' // one point in a wide circle
}
function motif(name) {
  return h('svg', {
    width: 40, height: 40, viewBox: '0 0 40 40', 'aria-hidden': 'true', focusable: 'false', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', className: 'q-motif'
  }, h('path', { d: MOTIFS[name] ?? MOTIFS.dot }))
}

export const TAB_IDS = ['surahs', 'feelings', 'mushaf']
// Tab arrows follow the UI direction (ArrowLeft = next in AR), wrapping.
export function tabKey(key, current, lang = DEFAULT_LANG) {
  const rtl = validLang(lang) === 'ar'
  const step = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 }[key]
  if (!step) return null
  const i = Math.max(0, TAB_IDS.indexOf(current))
  return TAB_IDS[(i + step + TAB_IDS.length) % TAB_IDS.length]
}
function PanelTabs({ player }) {
  const tab = useAtom(feelingUi.tab)
  const { lang, t } = useLang(player)
  const labels = { surahs: t.tabSurahs, feelings: t.tabFeelings, mushaf: t.tabMushaf }
  const choose = (id) => {
    if (id === tab) return
    feelingUi.feeling.set(null) // cleared on tab switch (design §States)
    feelingUi.lastCard.set(null)
    feelingUi.tab.set(id)
  }
  const onKeyDown = (e) => {
    const next = tabKey(e.key, tab, lang)
    if (!next) return
    e.preventDefault()
    choose(next)
    e.currentTarget.querySelector?.(`#q-tab-${next}`)?.focus?.()
  }
  return h('div', { role: 'tablist', 'aria-label': t.tabsLabel, className: 'q-tabs', onKeyDown },
    TAB_IDS.map((id) => h('button', {
      key: id, id: `q-tab-${id}`, type: 'button', role: 'tab', className: 'q-pill q-tab', 'aria-selected': String(tab === id),
      'aria-controls': 'q-tabpanel', tabIndex: tab === id ? 0 : -1, onClick: () => choose(id)
    }, labels[id])))
}

function FeelingGrid({ player }) {
  const ref = useRef(null)
  const { lang, t, sep } = useLang(player)
  useEffect(() => { // back from a detail: focus returns to the card that was open
    const last = feelingUi.lastCard.get()
    if (last) ref.current?.querySelector?.(`[data-feeling="${last}"]`)?.focus?.()
    feelingUi.lastCard.set(null)
  }, [])
  return h('div', { className: 'q-feel-grid' },
    h('h2', { className: 'q-feel-h2' }, t.feelAsk),
    h('p', { className: 'q-feel-sub q-muted' }, t.feelSub),
    h('div', { className: 'q-tickets', ref },
      FEELINGS.map((f, i) => {
        const ft = feelingText(f, lang)
        return h('div', { key: f.id, className: 'q-ticket-wrap' },
          h('button', {
            type: 'button', className: 'q-ticket', 'data-feeling': f.id, style: { '--f-hue': f.hue },
            'aria-label': `${ft.name}${sep}${t.card} ${i + 1} ${t.of} ${FEELINGS.length}`,
            onClick: () => feelingUi.feeling.set(f.id) // no auto-play on card choice
          },
          h('span', { className: 'q-ticket-body' },
            motif(f.motif),
            h('span', { className: 'q-ticket-text' },
              h('span', { className: 'q-ticket-name' }, ft.name),
              lang === 'en'
                ? h('span', { className: 'q-ticket-sub q-muted' }, ft.sub)
                // Quran text: never truncated (live test caught clipped ayah text). It wraps; see .q-ayah.
                : h('span', { className: 'q-ticket-sub q-ayah q-muted', lang: 'ar', dir: 'rtl' }, f.line2.text))),
          h('span', { className: 'q-ticket-stub', 'aria-hidden': 'true' }, h('span', { className: 'q-ticket-no q-num' }, f.id))))
      })))
}

function FeelingDetail({ player, f }) {
  const range = useAtom(player.s.range)
  useAtom(player.s.surahs)
  useAtom(player.s.surahsEn)
  const { lang, t, sep } = useLang(player)
  const titleRef = useRef(null)
  const listRef = useRef(null)
  useEffect(() => { titleRef.current?.focus?.() }, [f.id]) // chosen -> detail, focus to h2
  const picks = picksOf(f.id)
  const nameOf = (n) => player.surahName(n, lang)
  const arName = (n) => player.surahName(n, 'ar')
  const back = () => { feelingUi.lastCard.set(f.id); feelingUi.feeling.set(null) }
  const onKeyDown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); back(); return }
    if (listRef.current && e.target?.classList?.contains?.('q-frow')) moveFocus(listRef.current, '.q-frow', e)
  }
  const backBtn = h('button', { type: 'button', className: 'q-pill q-back', onClick: back }, t.back)
  return h('div', { className: 'q-feel-detail', onKeyDown },
    backBtn,
    h('h2', { className: 'q-feel-h2', tabIndex: -1, ref: titleRef }, feelingText(f, lang).name),
    h('p', { className: 'q-feel-ayah q-muted' }, arText(`«${f.line2.text}»`, 'q-feel-ayah-text'), ' ',
      h('span', { className: 'q-faint q-feel-ref' }, `(${nameOf(f.line2.surah)}: ${f.line2.ayah})`)),
    picks.length === 0
      ? h('div', { className: 'q-empty' }, h('div', null, t.feelEmpty))
      : h('div', { className: 'q-list q-flist', role: 'group', 'aria-label': t.feelList, ref: listRef },
        picks.map((p, i) => {
          const cp = cleanPick(p)
          const current = samePick(range, cp)
          const label = rangeLabel(cp, t)
          const basis = basisLabel(p.basis, lang)
          return h('button', {
            key: `${p.surah}:${p.ayahFrom ?? 'all'}:${i}`, type: 'button', className: 'q-row q-frow',
            'data-current': String(current), 'aria-current': current ? 'true' : undefined,
            'aria-label': `${t.surahPrefix} ${nameOf(cp.surah)}${sep}${label}${sep}${t.basis}: ${basis}`,
            onClick: () => { void player.playPick(p, picks) }
          },
          h('span', { className: 'q-num-badge q-num' }, String(cp.surah)),
          h('span', { className: 'q-row-name' },
            h('span', { className: 'q-row-primary' }, `${t.surahPrefix} ${nameOf(cp.surah)}`),
            lang === 'en' ? arText(arName(cp.surah), 'q-row-ar') : null,
            current && range?.fallback ? h('span', { className: 'q-hint', role: 'status' }, t.fromStart) : null),
          h('span', { className: 'q-pill q-basis' }, basis),
          h('span', { className: 'q-row-meta q-faint' }, label))
        })))
}

function FeelingFooter({ player }) {
  const { t } = useLang(player)
  return h('div', { className: 'q-feel-foot q-faint' },
    h('p', null, t.feelFoot),
    h('p', null, t.feelSources),
    h('p', null, h(ExternalLink, { player, href: 'https://tanzil.net' }, t.tanzil)))
}

function FeelingView({ player }) {
  const id = useAtom(feelingUi.feeling)
  const f = FEELINGS.find((x) => x.id === id)
  return h('div', { className: 'q-feel' }, f ? h(FeelingDetail, { player, f }) : h(FeelingGrid, { player }), h(FeelingFooter, { player }))
}

export { PanelTabs, FeelingView }
