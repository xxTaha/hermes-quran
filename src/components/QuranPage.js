import { useEffect } from '../host.js'
import { useAtom, feelingUi } from '../core/state.js'
import { h, useLang } from './shared.js'
import { NowPlayingCard } from './Player.js'
import { SurahList } from './SurahList.js'
import { PanelTabs, FeelingView } from './Feelings.js'
import { MushafView } from './Mushaf.js'
import { LangToggle, ThemeToggle } from './Preferences.js'

function SurahPanel({ player }) {
  const tab = useAtom(feelingUi.tab)
  return h('div', { className: 'q-panel' },
    h(PanelTabs, { player }),
    h('div', { role: 'tabpanel', id: 'q-tabpanel', 'aria-labelledby': `q-tab-${tab}`, className: 'q-tabpanel' },
      tab === 'feelings' ? h(FeelingView, { player }) : tab === 'mushaf' ? h(MushafView, { player }) : h(SurahList, { player })))
}

export function QuranPage({ player }) {
  const theme = useAtom(player.s.theme)
  const tab = useAtom(feelingUi.tab)
  const pref = useAtom(player.s.themePref)
  const { lang, t, dir } = useLang(player)
  useEffect(() => { void player.loadSurahs() }, [player])
  const onKeyDown = (e) => {
    const tg = e.target
    if (tg?.isContentEditable) return
    if (tg?.closest?.('input,textarea,select,button,a,[contenteditable],[contenteditable="true"],[role=slider],[role=option],[role=menuitemradio],[role=tab],[role=dialog]')) return
    const k = e.key.toLowerCase()
    if (e.defaultPrevented || e.nativeEvent?.isComposing || e.altKey || e.ctrlKey || (e.metaKey && k !== 'f')) return
    if (e.repeat && [' ', 'k', 'm', '[', ']', 'n', 'p'].includes(k)) { e.preventDefault(); return }
    if (k === ' ' || k === 'k') { e.preventDefault(); player.toggle() }
    else if (k === 'm') { e.preventDefault(); player.toggleMute() }
    else if (k === '/' || (k === 'f' && e.metaKey)) { e.preventDefault(); e.currentTarget.querySelector('.q-search input')?.focus() }
    else if (k === '[') { e.preventDefault(); player.stepRate(-1) }
    else if (k === ']') { e.preventDefault(); player.stepRate(1) }
    else if (k === 'n') { e.preventDefault(); player.next() }
    else if (k === 'p') { e.preventDefault(); player.prev() }
    else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !tg?.closest?.('.q-bk-region,.o-sky')) {
      const d = player.s.duration.get()
      if (!(d > 0)) return
      e.preventDefault()
      const step = e.shiftKey ? 30 : 5
      player.seek(player.s.elapsed.get() + (e.key === 'ArrowRight' ? step : -step))
    }
  }
  return h('div', { className: 'q-root orbit01', 'data-q-theme': theme, 'data-q-theme-pref': pref, 'data-tab': tab, style: { colorScheme: theme }, 'data-lang': lang, ref: player.attachTheme, dir, lang, role: 'region', 'aria-label': t.region, onKeyDown },
    h('div', { className: 'q-layout' },
      h('header', { className: 'q-head' },
        h('h1', { className: 'q-h1' },
          h('svg', { viewBox: '0 0 24 24', width: 23, height: 23, fill: 'none', stroke: 'currentColor', strokeWidth: 1.55, strokeLinejoin: 'round', 'aria-hidden': true },
            h('path', { d: 'M12 6C8.5 3.8 5 3.8 2 4.5v14c3-.5 6-.5 10 1.5 4-2 7-2 10-1.5v-14c-3-.7-6-.7-10 1.5Zm0 0v14M6 9l2 .5m8 0 2-.5M6 13l2 .5m8 0 2-.5' })),
          t.pageTitle),
        h('div', { className: 'q-head-tools' }, h(ThemeToggle, { player }), h(LangToggle, { player }))),
      h('div', { className: 'q-cols' }, h(NowPlayingCard, { player }), h(SurahPanel, { player })),
      h('div', { className: 'q-source q-faint' }, t.source)))
}
