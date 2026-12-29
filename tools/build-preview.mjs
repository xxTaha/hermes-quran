// Builds preview/index.html (pinned esm.sh React 18.3.1, matches tests/preview.test.mjs) and
// preview/offline.html (zero-network, vendored React 18.3.1 UMD in preview/vendor/ with ESM data: shims).
// Run: node tools/build-preview.mjs   (tests/preview.test.mjs fails when index.html is stale)
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { writePlugin } from './build-plugin.mjs'

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const dataUrl = (src) => `data:text/javascript;base64,${Buffer.from(src, 'utf8').toString('base64')}`

// Stub of @hermes/plugin-sdk: only what plugin.js touches. No Popover/SearchField/GlyphSpinner, so the plugin
// uses its own fallbacks (inline popover, plain search input, «…» spinner).
export const SDK_STUB = "// preview stub of @hermes/plugin-sdk\nexport const host = { navigate: (path) => console.info('[preview] navigate', path) }\n"

const REACT_SHIM = `const R = globalThis.React
export default R
export const { useState, useEffect, useRef, useMemo, useCallback, useContext, useLayoutEffect, useReducer, useSyncExternalStore, createContext, createElement, Fragment, memo, forwardRef, StrictMode, Children, cloneElement, isValidElement } = R
`
const JSX_SHIM = `const R = globalThis.React
const j = (type, props, key) => {
  const p = key === undefined ? props : { ...(props || {}), key }
  return R.createElement(type, p)
}
export const Fragment = R.Fragment
export const jsx = j
export const jsxs = j
`
const DOM_CLIENT_SHIM = `const RD = globalThis.ReactDOM
export const createRoot = RD.createRoot
export const hydrateRoot = RD.hydrateRoot
export default { createRoot, hydrateRoot }
`

export function build() {
  const template = readFileSync(at('preview/template.html'), 'utf8')
  const preview = readFileSync(at('preview/preview.src.js'), 'utf8')
  const plugin = readFileSync(at('desktop/plugin.js'), 'utf8')
  if (/<\/script/i.test(preview)) throw new Error('preview.src.js must not contain a closing script tag')
  return template
    .replace('__SDK_URL__', dataUrl(SDK_STUB))
    .replace('__PLUGIN_URL__', dataUrl(plugin))
    .replace('__PREVIEW_JS__', preview.trimEnd())
}

export function buildOffline() {
  const reactUmd = readFileSync(at('preview/vendor/react.production.min.js'), 'utf8')
  const reactDomUmd = readFileSync(at('preview/vendor/react-dom.production.min.js'), 'utf8')
  const html = build()
    .replace('<link rel="preconnect" href="https://esm.sh">\n', '')
    .replace(
      'React 18.3.1 comes from a pinned esm.sh build (preview only; the plugin never loads a CDN).',
      'Offline build: React 18.3.1 UMD is vendored in preview/vendor/ and inlined below (zero network requests).'
    )
    .replace('"react": "https://esm.sh/react@18.3.1"', `"react": "${dataUrl(REACT_SHIM)}"`)
    .replace('"react/jsx-runtime": "https://esm.sh/react@18.3.1/jsx-runtime"', `"react/jsx-runtime": "${dataUrl(JSX_SHIM)}"`)
    .replace('"react-dom/client": "https://esm.sh/react-dom@18.3.1/client?external=react"', `"react-dom/client": "${dataUrl(DOM_CLIENT_SHIM)}"`)
  const umdScripts = `<script>\n${reactUmd}\n</script>\n<script>\n${reactDomUmd}\n</script>\n`
  return html.replace('<script type="importmap">', () => `${umdScripts}<script type="importmap">`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writePlugin()
  writeFileSync(at('preview/index.html'), build())
  console.log('preview/index.html written')
  if (existsSync(at('preview/vendor/react.production.min.js')) && existsSync(at('preview/vendor/react-dom.production.min.js'))) {
    writeFileSync(at('preview/offline.html'), buildOffline())
    console.log('preview/offline.html written')
  }
}
