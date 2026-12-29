# Contributing to Quran

Reports and pull requests in Arabic or English are welcome. For Quran text, recitation or timing issues, please include a precise reference such as surah 112, ayah 3. Include the reciter and timestamp for audio. Avoid sharing private logs or screenshots of unrelated conversations.

## Build and test

Edit [src/](src/) and commit the rebuilt [desktop/plugin.js](desktop/plugin.js) with your changes. Hermes installs only that file. Use Node.js 24 or newer. No dependency installation is required.

```sh
npm run build
npm run check
npm test
```

`node tools/build-plugin.mjs` also works without npm. Add `--check` to detect a missing or outdated bundle without writing files. CI checks the committed bundle before generating previews.

Run `npm run preview` to build the plugin and both previews. Open `preview/offline.html` for the network-free version. The alternative `preview/index.html` loads React from esm.sh. Both use simulated audio, responses and timing data. Rebuild after edits if a local preview exists.

## Where to edit

| Path | Responsibility |
| --- | --- |
| [src/index.js](src/index.js) and [host.js](src/host.js) | Register the page, sidebar and status chip, dispose resources and import the three host modules. |
| [src/core/](src/core/) | Player lifecycle, API requests, playback rules, practice, storage and themes. Start at [player.js](src/core/player.js). |
| [src/components/](src/components/) | React views and controls. [QuranPage.js](src/components/QuranPage.js) composes the main page. |
| [src/mushaf/](src/mushaf/) | Text decoding, integrity checks, page layout and navigation. |
| [src/graphics/](src/graphics/) | Procedural lunar canvas, orbital sky, Pearl daylight surface and practice markers. |
| [src/styles/](src/styles/) | Stylesheets in injection order, defined in [index.js](src/styles/index.js). |
| [src/data/locales.js](src/data/locales.js) | Arabic and English interface strings. |

## How modules are bundled

[The build script](tools/build-plugin.mjs) combines modules in the order listed in `sections` and rejects duplicate top-level declarations across modules. Add each new module once and import it from the entry graph. All top-level names share one scope in Hermes. Use unique names and named imports such as `import { clampSurah } from './playback.js'` (single-line or multi-line). Use `export { name }` for internal bindings. Inline exports such as `export function` remain public in the bundle.

The build embeds CSS and two generated data blocks. The imports `quran:feelings` and `quran:text` exist only during development. [Build tests](tests/build.test.mjs) load the source modules independently and compare them with the installable file.

## Data and review

- [data/feelings.js](data/feelings.js) holds listening suggestions. Include a reference and identify editorial choices. Run `node tools/feeling-references.mjs` and rebuild after edits. Preserve all license notices.
- Keep the [Tanzil source](data/tanzil/quran-simple.txt) verbatim. Report discrepancies with an exact reference. Never hand-edit the text or generated blocks. See [source terms](SOURCES.md).
- [tests/fixtures/probe-plugin.js](tests/fixtures/probe-plugin.js) is an isolated SDK fixture for the probe tests. Install only the main plugin.

For interface changes, include the steps to reproduce and check both Arabic and English in light and dark themes. For playback changes, say whether you tried real audio in Hermes Desktop or used the simulator. Include your test results and note any checks you could not run.
