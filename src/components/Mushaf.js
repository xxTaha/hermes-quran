import { useEffect, useRef, useState, useSyncExternalStore } from '../host.js'
import { FONT_SCALE_MIN, FONT_SCALE_MAX, FONT_SCALE_STEP } from '../core/storage.js'
import { fill } from '../data/locales.js'
import { useAtom } from '../core/state.js'
import { TEXT_MODE } from '../mushaf/encoding.js'
import { getSurahAyahs, verifyText, textVerdict } from '../mushaf/text.js'
import { bookFit, layoutCached, viewOfPage, viewCount, pagesOfView, anchorView, viewAyah, makeMeasurer } from '../mushaf/layout.js'
import { ayahAt, targetPage } from '../core/timings.js'
import { bookStep, keyToAction, swipeToAction, turnMs, shownView, commitTurn, requestTurn, goTo, bookSession, openingPhase, OPEN_SAFETY_MS, CLOSE_SAFETY_MS, bookMotion } from '../mushaf/navigation.js'
import { h, useLang, IconButton, ExternalLink } from './shared.js'
import { CoverArt, Cartouche, Medallion, BookPage, BookMiniBar } from './BookPage.js'
import { DEFAULT_FIT, sameFit, afterPaint, useReducedMotion } from './motion.js'

// v0.5c: one book DOM for every phase (closed → opening → open → closing). §3 cover hinge, §5 turns, §8 a11y.
// At rest: 2 static pages, no will-change, book transform none (text crisp). During a turn: + a leaf with 2 faces.
export function MushafView({ player }) {
  const n = useAtom(player.s.surahNo)
  const reciterId = useAtom(player.s.reciterId)
  const status = useAtom(player.s.status)
  const timings = useAtom(player.s.timings)
  useAtom(player.s.surahs)
  useAtom(player.s.surahsEn)
  const { lang, t } = useLang(player)
  const fontScale = useAtom(player.s.fontScale)
  const reduced = useReducedMotion()
  const freeze = useAtom(bookMotion.freeze)
  const [savedBook] = useState(() => player.readBook())
  const [start] = useState(() => openingPhase(savedBook, bookSession, reduced))
  const [phase, setPhase] = useState(start.phase)
  const [play, setPlay] = useState(start.play) // a stored open book: play the opening once this session
  const [verdict, setVerdict] = useState(textVerdict)
  const [fit, setFit] = useState(DEFAULT_FIT)
  const [bk, setBk] = useState({ view: 0, follow: true, fade: false, turn: null })
  const [said, setSaid] = useState('')
  const restoredAyah = useRef(false)
  const panelRef = useRef(null)
  const prev = useRef(null)
  const regionRef = useRef(null)
  const coverRef = useRef(null)
  const timer = useRef(null)
  const focusTo = useRef(null) // 'region' | 'cover' after a user open/close
  const swipe = useRef(null)
  const open = phase !== 'closed' || play
  const arName = player.surahName(n, 'ar')
  const name = player.surahName(n, lang)

  const settle = (p) => {
    clearTimeout(timer.current)
    setPhase(p)
    if (p === 'open') bookSession.played = true
  }
  const openBook = (user) => {
    player.writeBook(true, n, savedBook.surah === n ? savedBook.ayah : undefined)
    focusTo.current = user ? 'region' : null
    if (reduced) return settle('open')
    clearTimeout(timer.current)
    setPhase('opening') // ends on the cover's transitionend; the timer is the safety net
    if (bookMotion.freeze.get() === null) timer.current = setTimeout(() => settle('open'), OPEN_SAFETY_MS) // no net while the preview freezes
  }
  const closeBook = () => {
    const lastAyah = layout ? viewAyah(layout, view, mode) : (savedBook.surah === n ? savedBook.ayah : undefined)
    player.writeBook(false, n, lastAyah)
    focusTo.current = 'cover'
    setBk((s) => commitTurn(s))
    if (reduced) return settle('closed')
    clearTimeout(timer.current)
    setPhase('closing')
    if (bookMotion.freeze.get() === null) timer.current = setTimeout(() => settle('closed'), CLOSE_SAFETY_MS)
  }
  useEffect(() => { // the stored-open book on the first mount of a session
    if (!play) return undefined
    let live = true
    setPlay(false)
    afterPaint(() => { if (live) openBook(false) })
    return () => { live = false }
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => { // focus: the region after a user open, the cover after a close
    const to = focusTo.current
    if (to === 'region' && phase === 'open') { focusTo.current = null; regionRef.current?.focus?.({ preventScroll: true }) }
    if (to === 'cover' && phase === 'closed') { focusTo.current = null; coverRef.current?.focus?.({ preventScroll: true }) }
  }, [phase])

  useEffect(() => { // geometry only here (ResizeObserver, debounced 120 ms)
    const el = panelRef.current
    if (!el) return undefined
    const cols = el.closest?.('.q-cols')
    const narrow = () => !cols || globalThis.getComputedStyle?.(cols)?.flexDirection !== 'row'
    const measure = () => {
      const f = bookFit(el.clientWidth, narrow() ? Infinity : el.clientHeight, globalThis.innerHeight || 800, player.s.fontScale.get())
      setFit((p) => (sameFit(p, f) ? p : f))
    }
    measure()
    if (narrow()) el.scrollIntoView?.({ block: 'start' })
    if (typeof ResizeObserver !== 'function') return undefined
    let tm = null
    const ro = new ResizeObserver(() => { clearTimeout(tm); tm = setTimeout(measure, 120) })
    ro.observe(el)
    return () => { ro.disconnect(); clearTimeout(tm) }
  }, [fontScale])
  useEffect(() => { // the hash gate runs on first open only
    if (!open || verdict) return undefined
    let live = true
    verifyText().then((v) => { if (live) setVerdict(v) })
    return () => { live = false }
  }, [open, verdict])
  // `player` is a dependency: the preview (and any remount) can hand a new player to the same view.
  useEffect(() => { if (open) void player.loadTimings() }, [open, n, reciterId, player])

  const textOk = verdict === TEXT_MODE
  const ayahs = textOk ? getSurahAyahs(n) : []
  const mode = fit.mode
  const measure = textOk ? makeMeasurer(fit.fontPx) : null
  const layout = textOk ? layoutCached(`${n}|${fit.fontPx}|${fit.lineW}|${fit.lines}`, {
    ayahs, surah: n, measure, spaceW: measure(' '), markW: fit.fontPx * 1.6, lineW: fit.lineW, lines: fit.lines
  }) : null
  const pageCount = layout ? layout.pages.length : 1
  const views = viewCount(pageCount, mode)
  const view = Math.min(bk.view, views - 1)
  const turn = bk.turn && layout && phase === 'open' ? bk.turn : null
  const key = `${reciterId}|${n}`
  const rows = timings.key === key && timings.state === 'ok' ? timings.rows : null
  const live = status !== 'idle'
  const opts = { mode, views, reduced: reduced || phase !== 'open' }
  // One string per (ayah, page): the book re-renders only when either changes, never on every timeupdate.
  const snap = useSyncExternalStore(player.s.elapsed.listen, () => {
    if (!rows || !live) return '-1|'
    const ms = player.s.elapsed.get() * 1000
    const tp = layout ? targetPage(layout, rows, ms) : null
    return `${ayahAt(rows, ms)}|${tp ?? ''}`
  })
  const [curS, tpS] = snap.split('|')
  const cur = Number(curS)
  const tp = tpS === '' ? null : Number(tpS)

  if (prev.current && prev.current.layout === layout && prev.current.n === n && prev.current.mode === mode) {
    prev.current.view = view
  }
  useEffect(() => { // surah change (crossfade to page 1, follow on) and resize anchor (keep the first ayah in view)
    const p = prev.current
    if (!restoredAyah.current && layout && savedBook.surah === n && savedBook.ayah > 1 && status === 'idle') {
      restoredAyah.current = true
      const v = anchorView(layout, savedBook.ayah, mode)
      if (v > 0) setBk((s) => ({ ...s, view: v, follow: false, fade: false, turn: null }))
    } else if (layout) restoredAyah.current = true
    if (p && p.n !== n) setBk((s) => ({ ...bookStep(s, { type: 'surah' }), turn: null }))
    else if (p && layout && p.layout && p.layout !== layout) {
      const a = viewAyah(p.layout, p.view, p.mode)
      setBk((s) => ({ ...s, view: anchorView(layout, a, mode), fade: false, turn: null }))
    }
    prev.current = { n, layout, view, mode }
  }, [n, layout, mode, status])
  useEffect(() => { // auto-turn while following: the same turn as a manual one (adjacent), a crossfade if farther
    if (tp === null || !rows || !layout) return
    const target = viewOfPage(tp, mode)
    setBk((s) => (s.follow ? goTo(s, target, opts) : s))
  }, [tp, mode, !!rows, views, phase === 'open', reduced])
  useEffect(() => { // safety: commit a turn whose animationend never came (not while the preview freezes it)
    if (!turn || freeze !== null) return undefined
    const id = setTimeout(() => setBk((s) => (s.turn === turn ? commitTurn(s) : s)), turn.ms + 150)
    return () => clearTimeout(id)
  }, [turn, freeze])

  function indicator(v) {
    if (mode !== 'spread') return fill(t.bkPage, { n: v + 1, m: pageCount })
    const ps = pagesOfView(v, mode, pageCount)
    return ps.left === null ? fill(t.bkPage, { n: ps.right + 1, m: pageCount }) : fill(t.bkPages, { a: ps.right + 1, b: ps.left + 1, m: pageCount })
  }
  const browse = (step) => { // manual: browse only (follow off); announced in the aria-live indicator
    if (phase !== 'open' || !layout) return
    const s = { ...bk, view }
    const nx = step(s)
    if (nx === s) return
    setBk({ ...nx, follow: false })
    const sv = shownView(nx)
    player.writeBook(true, n, viewAyah(layout, sv, mode))
    setSaid(indicator(sv))
  }
  const turnTo = (dir) => browse((s) => requestTurn(s, dir, opts))
  const jumpTo = (to) => browse((s) => goTo(s, to, opts))
  const seekAyah = (a) => {
    const row = rows?.find((r) => r[0] === a)
    if (!row) return
    setBk((s) => bookStep(s, { type: 'medallion' }))
    player.playFrom(row[1])
  }
  const onKeyDown = (e) => {
    const act = keyToAction(e.key, lang)
    if (!act || !layout || phase !== 'open') return
    e.preventDefault()
    if (act === 'next' || act === 'prev') turnTo(act)
    else jumpTo(act === 'first' ? 0 : views - 1)
  }
  const onPointerDown = (e) => { swipe.current = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY, at: e.timeStamp } : null }
  const onPointerUp = (e) => {
    const s0 = swipe.current
    swipe.current = null
    if (!s0) return
    const act = swipeToAction(e.clientX - s0.x, e.clientY - s0.y, e.timeStamp - s0.at, lang)
    if (act) turnTo(act)
  }
  const onTransitionEnd = (e) => {
    if (e.propertyName !== 'transform') return
    if (phase === 'opening' && e.target?.classList?.contains('q-bk-cover')) settle('open')
    else if (phase === 'closing' && e.target === e.currentTarget) settle('closed')
  }
  const onAnimationEnd = (e) => {
    if (e.target !== e.currentTarget || !/^q-bk-(fwd|back|s-)/.test(e.animationName)) return
    setBk((s) => (s.turn === turn ? commitTurn(s) : s))
  }

  const style = {
    '--q-bk-w': `${fit.W}px`, '--q-bk-h': `${fit.H}px`, '--q-bk-fs': `${fit.fontPx}px`, '--q-bk-lh': `${fit.lineH}px`,
    '--q-bk-px': `${fit.padX}px`, '--q-bk-py': `${fit.padY}px`, '--q-bk-lw': `${fit.lineW}px`
  }
  const pageProps = { layout, cur, timed: !!rows, t, onSeek: seekAyah, name: arName, count: ayahs.length }
  const timingsNote = open && verdict && timings.key === key && timings.state === 'none'
    ? h('div', { className: 'q-hint q-bk-note', role: 'status' }, t.bkNoTimings) : null
  const regionProps = { className: 'q-bk-region', role: 'region', 'aria-label': fill(t.bkRegion, { name }), tabIndex: -1, ref: regionRef }

  let body
  if (phase === 'open' && verdict && !textOk) { // marker mode: flat, no 3D (unverified text is never drawn)
    const count = player.surah().ayahs
    body = h('div', regionProps,
      h('div', { className: 'q-hint q-bk-note', role: 'status' }, t.bkUnverified),
      h('div', { className: 'q-bk-stage' },
        h('div', { className: 'q-bk-book q-bk-markers', 'data-bk': 'open', 'data-mode': 'single', style },
          h('div', { className: 'q-bk-page', lang: 'ar', dir: 'rtl' },
            h('div', { className: 'q-bk-frame', 'aria-hidden': 'true' }),
            h(Cartouche, { name: arName, count }),
            h('div', { className: 'q-bk-grid' }, Array.from({ length: count }, (_, i) => h(Medallion, { key: i, a: i + 1, cur, timed: !!rows, t, onSeek: seekAyah, first: true })))))),
      h('div', { className: 'q-bk-controls', dir: 'ltr' },
        h(IconButton, { label: t.bkClose, name: 'close', className: 'q-bk-btn', onClick: closeBook })),
      timingsNote)
  } else {
    const real = (p) => (p === null || p === undefined || p < 0 || p >= pageCount ? null : p)
    const page = (p, copy = false) => h(BookPage, { ...pageProps, p: real(p) ?? -1, blank: real(p) === null, copy })
    const ps = pagesOfView(view, mode, pageCount)
    const under = turn ? turn.plan.under : mode === 'spread' ? { R: ps.right, L: ps.left } : { S: view }
    const castOn = turn ? { L: 'R', R: 'L', S: 'S' }[turn.plan.side] : null
    const cast = (slot) => (castOn === slot ? h('div', { className: 'q-bk-cast', 'aria-hidden': 'true' }) : null)
    const shade = () => h('div', { className: 'q-bk-shade', 'aria-hidden': 'true' })
    const statics = mode === 'spread'
      ? [h('div', { key: 'L', className: 'q-bk-L q-bk-lookL' }, page(under.L), cast('L')), h('div', { key: 'R', className: 'q-bk-R q-bk-lookR' }, page(under.R), cast('R'))]
      : [h('div', { key: 'S', className: 'q-bk-S q-bk-lookS' }, page(under.S), cast('S'))]
    const leaf = turn ? h('div', {
      key: `leaf${turn.plan.to}${turn.dir}${turn.fast}`, className: 'q-bk-leaf', 'data-side': turn.plan.side, 'data-dir': turn.dir, 'aria-hidden': 'true', onAnimationEnd
    },
    h('div', { className: `q-bk-face q-bk-front q-bk-look${turn.plan.side}` }, page(turn.plan.front, true), shade()),
    turn.plan.back === null ? null : h('div', { className: `q-bk-face q-bk-rear q-bk-look${turn.plan.side === 'L' ? 'R' : 'L'}` }, page(turn.plan.back, true), shade())) : null
    const closed = phase === 'closed'
    const bookW = mode === 'spread' ? 2 * fit.W : fit.W
    // Data vars only (geometry, perspective, turn duration, preview freeze point); visuals stay in the CSS.
    const stageVars = { '--q-bk-persp': `${Math.max(1600, Math.round(2.4 * bookW))}px` }
    const bookVars = { ...style, '--q-bk-turn': `${turn ? turn.ms : turnMs(mode, false)}ms`, '--q-bk-freeze': String(freeze ?? 0) }
    body = h('div', { ...regionProps, onKeyDown },
      phase === 'open' && !verdict ? h('div', { className: 'q-hint q-bk-note', role: 'status' }, t.bkLoading) : null,
      h('div', { className: 'q-bk-stage', style: stageVars, onPointerDown, onPointerUp, onPointerCancel: () => { swipe.current = null } },
        h('div', {
          className: 'q-bk-book', 'data-bk': phase, 'data-mode': mode, 'data-fade': bk.fade && !turn ? 'true' : 'false',
          'data-turning': turn ? 'true' : undefined, 'data-freeze': turn && freeze !== null ? 'true' : undefined,
          style: bookVars,
          onTransitionEnd
        },
        h('div', { className: 'q-bk-back', 'aria-hidden': 'true' }),
        h('div', { className: 'q-bk-edge-fore', 'aria-hidden': 'true' }),
        h('div', { className: 'q-bk-edge-foot', 'aria-hidden': 'true' }),
        h('div', { key: `${n}:${view}:${mode}`, className: 'q-bk-spread' }, statics),
        leaf,
        h('button', {
          type: 'button', className: 'q-bk-cover', ref: coverRef, 'aria-label': t.bkOpen, title: t.bkOpen,
          disabled: !closed, tabIndex: closed ? undefined : -1, onClick: () => { if (closed) openBook(true) }
        },
        h('span', { className: 'q-bk-cover-face' }, h(CoverArt, { t })),
        h('span', { className: 'q-bk-backface', 'aria-hidden': 'true' })))),
      open ? h('div', { className: 'q-bk-controls', dir: 'ltr' },
        h(IconButton, { label: t.bkNext, name: 'left', className: 'q-bk-btn', onClick: () => turnTo('next'), disabled: shownView(bk) >= views - 1 || !layout }),
        h('span', { className: 'q-bk-ind q-num' }, indicator(Math.min(shownView(bk), views - 1))),
        !bk.follow && rows ? h('button', {
          type: 'button', className: 'q-pill q-bk-follow',
          onClick: () => setBk((s) => ({ ...(tp === null ? s : goTo(s, viewOfPage(tp, mode), opts)), follow: true }))
        }, t.bkFollow) : null,
        h('button', {
          type: 'button', className: 'q-pill q-bk-font', 'aria-label': t.fontSmaller, title: t.fontSmaller,
          disabled: fontScale <= FONT_SCALE_MIN, onClick: () => player.setFontScale(fontScale - FONT_SCALE_STEP)
        }, 'A−'),
        h('button', {
          type: 'button', className: 'q-pill q-bk-font', 'aria-label': t.fontLarger, title: t.fontLarger,
          disabled: fontScale >= FONT_SCALE_MAX, onClick: () => player.setFontScale(fontScale + FONT_SCALE_STEP)
        }, 'A+'),
        h(IconButton, { label: t.bkClose, name: 'close', className: 'q-bk-btn', onClick: closeBook, disabled: phase !== 'open' }),
        h(IconButton, { label: t.bkPrev, name: 'right', className: 'q-bk-btn', onClick: () => turnTo('prev'), disabled: shownView(bk) <= 0 || !layout })) : null,
      h('div', { className: 'q-sr', 'aria-live': 'polite' }, said),
      timingsNote)
  }
  return h('div', { className: 'q-bk', ref: panelRef, 'data-mode': mode, 'data-reduced': reduced ? 'true' : 'false' },
    h(BookMiniBar, { player, name }),
    body,
    h('div', { className: 'q-bk-notice q-faint' }, h(ExternalLink, { player, href: 'https://tanzil.net' }, t.bkNotice)))
}
