import { jsx } from './host.js'
import { ID, PAGE_PATH } from './core/config.js'
import { AR } from './data/locales.js'
import { resetFeelingUi } from './core/state.js'
import { createPlayer } from './core/player.js'
import { createThemeWatcher } from './core/theme.js'
import { QuranPage } from './components/QuranPage.js'
import { StatusChip } from './components/StatusChip.js'
import { injectStyle } from './styles/index.js'

export default {
  id: ID,
  name: AR.name,
  description: 'Listen to the Quran: 114 surahs, 6 reciters (MP3Quran.net).',
  defaultEnabled: true,
  register(ctx) {
    const removeStyle = injectStyle()
    const player = createPlayer(ctx)
    const themeWatch = createThemeWatcher(ctx, player.s.detected) // v0.5a: feeds `detected` only
    player.attachTheme = themeWatch.attach
    themeWatch.start()
    const contributions = [
      { id: 'page', area: 'routes', data: { path: PAGE_PATH }, render: () => jsx(QuranPage, { player }) },
      { id: 'nav', area: 'sidebar.nav', data: { path: PAGE_PATH, label: AR.nav, codicon: 'book' } },
      { id: 'chip', area: 'statusBar.right', order: 20, render: () => jsx(StatusChip, { player }) }
    ]
    const off = typeof ctx.registerMany === 'function'
      ? ctx.registerMany(contributions)
      : contributions.map((c) => ctx.register(c))
    if (typeof ctx.onDispose === 'function') {
      ctx.onDispose(() => { player.dispose(); themeWatch.dispose(); resetFeelingUi(); removeStyle() })
    }
    return off
  }
}
