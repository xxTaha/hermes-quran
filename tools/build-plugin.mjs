// Link the development modules into the single ESM file Hermes loads.
// Each row is a section in topological order (preserving CSS cascade order).
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { block as feelings } from './embed-feelings.mjs'
import { block as tanzil } from '../scripts/embed-tanzil.mjs'

const root = new URL('../src/', import.meta.url)
export const output = fileURLToPath(new URL('../desktop/plugin.js', import.meta.url))
const sections = [
  ['host'],
  ['core/config', 'core/storage', 'core/preferences'],
  ['data/locales', 'quran:feelings'],
  ['core/catalogue'],
  ['core/playback'],
  ['core/state'],
  ['core/timings'],
  ['core/metadata'],
  ['core/sleep'],
  ['core/ranges'],
  ['core/practice'],
  ['core/theme'],
  ['mushaf/encoding'],
  ['mushaf/text'],
  ['mushaf/layout'],
  ['mushaf/navigation'],
  ['core/player'],
  ['components/shared'],
  ['components/motion'],
  ['components/Menus'],
  ['graphics/moon', 'graphics/pearl'],
  ['components/PearlSurface'],
  ['graphics/orbit', 'graphics/markers', 'graphics/progress'],
  ['components/SkyPins', 'components/OrbitSky'],
  ['components/Volume', 'components/Transport'],
  ['components/Waveform', 'components/StatusChip', 'components/SurahList'],
  ['components/Practice', 'components/Sakina', 'components/Player'],
  ['components/Feelings'],
  ['components/BookPage'],
  ['components/Mushaf'],
  ['components/Preferences'],
  ['components/QuranPage'],
  ['styles/index'],
  ['index'],
  ['quran:text']
]
export const modules = sections.flat()
const hostImports = new Set(['react', 'react/jsx-runtime', '@hermes/plugin-sdk'])

export function generated(id) {
  switch (id) {
    case 'quran:feelings': return feelings()
    case 'quran:text': return tanzil()
    default: throw new Error('Unknown generated module: ' + id)
  }
}

function stylesheet(name, file) {
  const css = readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
  // Escape template syntax so CSS text survives JS evaluation unchanged.
  const text = css.replace(/\\|`|\$\{/g, (token) => '\\' + token)
  return 'const ' + name + ' = `\n' + text + '`'
}

// Match single-line or multi-line static imports and internal re-export lists.
const IMPORT_RE = /^import\s+([\s\S]*?)\s+from\s+'([^']+)'$/gm
const EXPORT_LIST_RE = /^export\s*\{[\s\S]*?\}$/gm
const BINDING_LIST_RE = /^\{\s*\w+(?:\s*,\s*\w+)*\s*,?\s*\}$/

// Collect top-level declarations to prevent silent flat-scope collisions across modules.
const TOP_DECL_RE = /^(?:export\s+)?(?:(?:async\s+)?function|const|let|var|class)\s+(\w+)/gm

// Local imports use matching binding names across modules. Only host imports
// and public "export const/function/default" declarations ship in the bundle.
function link(id, seenDecls) {
  if (id.startsWith('quran:')) return generated(id)
  const file = new URL(id + '.js', root)
  const source = readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
  const stripped = source.replace(IMPORT_RE, (line, binding, specifier) => {
    if (id === 'host' && hostImports.has(specifier)) return line
    if (/^\w+$/.test(binding) && /^\.\/[\w-]+\.css$/.test(specifier)) {
      return stylesheet(binding, new URL(specifier, file))
    }
    const url = new URL(specifier, file)
    const dep = specifier.startsWith('quran:')
      ? specifier
      : /^\.\.?\//.test(specifier) && url.href.startsWith(root.href) && url.href.endsWith('.js') &&
        url.href.slice(root.href.length, -3)
    if (!modules.includes(dep) || !BINDING_LIST_RE.test(binding)) {
      throw new Error(`${id}: unsupported import: ${line}`)
    }
    return ''
  }).replace(EXPORT_LIST_RE, (line) => {
    if (!/^export\s*\{\s*\w+(?:\s*,\s*\w+)*\s*,?\s*\}$/.test(line)) {
      throw new Error(`${id}: unsupported export list: ${line}`)
    }
    return ''
  }).trim()

  if (seenDecls) {
    for (const match of stripped.matchAll(TOP_DECL_RE)) {
      const name = match[1]
      if (seenDecls.has(name)) {
        throw new Error(`Duplicate top-level declaration "${name}" in ${id} (already declared in ${seenDecls.get(name)})`)
      }
      seenDecls.set(name, id)
    }
  }
  return stripped
}

export function buildPlugin() {
  const seenDecls = new Map()
  const source = sections.map((row) => row.map((id) => link(id, seenDecls)).join('\n') + '\n').join('\n')
  const imports = source.split('\n').filter((line) => /^\s*import\b/.test(line))
    .map((line) => /^import .* from '([^']+)'$/.exec(line)?.[1])
  if (imports.length !== hostImports.size || ![...hostImports].every((id) => imports.includes(id))) {
    throw new Error('Expected only the three Hermes host imports')
  }
  return source
}

export function writePlugin({ check = false } = {}) {
  const source = buildPlugin()
  const same = existsSync(output) && readFileSync(output).equals(Buffer.from(source))
  if (!same && check) throw new Error('Missing or stale desktop/plugin.js. Run node tools/build-plugin.mjs')
  if (!same) {
    // Reject invalid JS before replacing a working installable file.
    execFileSync(process.execPath, ['--input-type=module', '--check'], { input: source })
    mkdirSync(dirname(output), { recursive: true })
    const tmp = output + '.' + process.pid + '.tmp'
    writeFileSync(tmp, source, { flag: 'wx' })
    try {
      renameSync(tmp, output)
    } finally {
      if (existsSync(tmp)) unlinkSync(tmp)
    }
  }
  console.log(`desktop/plugin.js ${same ? 'up to date' : 'built'} (${Buffer.byteLength(source)} bytes)`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writePlugin({ check: process.argv.includes('--check') })
}
