# hermes-quran · source & license register

The [MIT license](LICENSE) covers original code and documentation. See [third-party notices](THIRD_PARTY_NOTICES.md) for the Quran text, streamed recordings and preview libraries.

| Source | URL / Location | License / Terms | Review Date | Distribution Mode | Status & Notes |
|---|---|---|---|---|---|
| **MP3Quran.net (v4 API & audio CDN)** | `https://api.mp3quran.net/v4` · `https://www.mp3quran.net/` · docs: `https://docs.mp3quran.net` · privacy: `https://www.mp3quran.net/eng/privacy`, `https://www.mp3quran.net/ar/privacy` | Custom open-access statement (no formal OSI or CC license) | 2026-12-28 | **Streamed only** at runtime (API credentials omitted); zero MP3 files bundled | The provider and reciter are credited in the player. See the usage note below. |
| **Tanzil Quran Text (`quran-simple.txt`, v1.1)** | `data/tanzil/quran-simple.txt` and embedded `QT:BEGIN`..`QT:END` block in `desktop/plugin.js` · downloaded from `https://tanzil.net/pub/download/index.php?marks=true&sajdah=true&rub=false&tatweel=true&quranType=simple&outType=txt-2&agree=true` (via `https://tanzil.net/docs/download`) · license: `https://tanzil.net/docs/text_license` | **Creative Commons Attribution 3.0 (CC BY 3.0)** — verbatim only, **no modification allowed** | 2026-12-28 | **Embedded verbatim** (SHA-256 pinned in `tests/feelings.test.mjs` and verified at runtime) | Verbatim copyright block included in `data/tanzil/quran-simple.txt`, `desktop/plugin.js` header, and `THIRD_PARTY_NOTICES.md`. Link to `https://tanzil.net` shown in UI. |
| **By feeling references** | `quran.com`, `islamqa.info`, `islamweb.net`, `sunnah.com`, `surahquran.com` (detailed per-pick register in [`docs/feelings-sources.md`](docs/feelings-sources.md)) | External reference links (not republished verbatim) | 2026-12-03 | Referenced by URL in `data/feelings.js` (64 picks across 10 cards) | Suggestions for listening and reflection only; not a fatwa or medical advice. |
| **React 18.3.1 (preview-only UMD)** | `preview/vendor/react.production.min.js`, `preview/vendor/react-dom.production.min.js`, `preview/vendor/LICENSE-react.txt` · fetched from npm registry `react-18.3.1.tgz` and `react-dom-18.3.1.tgz` (`umd/`) | **MIT License** (Meta Platforms / Facebook, Inc. and its affiliates) | 2026-12-28 | **Vendored for offline local preview only** (`preview/offline.html`); never imported by `desktop/plugin.js` | SHA-256 checksums recorded below. `desktop/plugin.js` stays a single file with 3 imports (`@hermes/plugin-sdk`, `react`, `react/jsx-runtime`). |

## Artwork and development credits

- The lunar surface and orbital sky in [src/graphics/moon.js](src/graphics/moon.js) and [src/graphics/pearl.js](src/graphics/pearl.js) are generated procedurally on HTML5 Canvas as original code under the project's [MIT license](LICENSE). No external photographic or image assets are bundled in [desktop/plugin.js](desktop/plugin.js).
- Both screenshots show this plugin running in its silent preview. The Mushaf uses the Tanzil text credited below.
- The [Hermes Agent Radio plugin](https://github.com/Sahil-SS9/hermes-agent-radio-plugin) informed the design of the SDK probe and the approach to testing with stubbed host imports.

## MP3Quran.net usage

The provider's [copyright statement](https://apiquran.mp3quran.net/ar/privacy) allows developers to use links to its material. The plugin streams recordings directly from the provider. It does not redistribute recordings or claim permission to relicense them. This project is independent of MP3Quran.

## Routes used by `desktop/plugin.js`

- `GET https://api.mp3quran.net/v4/surahs?locale=ar|en` — 114 surah names, ayah counts, and revelation place (bundled fallback used offline).
- `GET https://api.mp3quran.net/v4/recitations/{code}/surahs/{n}` — returns `data.files.original.url` (HTTPS audio stream).
- `GET https://api.mp3quran.net/v4/recitations/{code}/surahs/{n}/ayah-timings?ayah={from}-{to}` — ayah start/end timestamps for Mushaf sync and Memorize loops.

Curated reciters (Hafs 'an 'Asim, murattal): `mishary-alafasy/r1`, `ahmad-ajmi/r1`, `abdulrahman-sudais/r1`, `maher-muaiqly/r1`, `mahmoud-husary/r1`, `muhammad-minshawi/r1`. API requests use `credentials: 'omit'`. The host media element handles audio streams.

## Tanzil Quran Text verbatim copyright block

```text
Tanzil Quran Text (Simple, Version 1.1)
Copyright (C) 2007-2026 Tanzil Project
License: Creative Commons Attribution 3.0

This copy of the Quran text is carefully produced, highly
verified and continuously monitored by a group of specialists
at Tanzil Project.

TERMS OF USE:

- Permission is granted to copy and distribute verbatim copies
  of this text, but CHANGING IT IS NOT ALLOWED.

- This Quran text can be used in any website or application,
  provided that its source (Tanzil Project) is clearly indicated,
  and a link is made to tanzil.net to enable users to keep
  track of changes.

- This copyright notice shall be included in all verbatim copies
  of the text, and shall be reproduced appropriately in all files
  derived from or containing substantial portion of this text.

Please check updates at: http://tanzil.net/updates/
```

## Vendored preview checksums (`preview/vendor/`)

| File | SHA-256 | Source tarball |
|---|---|---|
| `react.production.min.js` | `d949f1c3687aedadcedac85261865f29b17cd273997e7f6b2bfc53b2f9d4c4dd` | `https://registry.npmjs.org/react/-/react-18.3.1.tgz` (`package/umd/`) |
| `react-dom.production.min.js` | `35f4f974f4b2bcd44da73963347f8952e341f83909e4498227d4e26b98f66f0d` | `https://registry.npmjs.org/react-dom/-/react-dom-18.3.1.tgz` (`package/umd/`) |
| `LICENSE-react.txt` | `52412d7bc7ce4157ea628bbaacb8829e0a9cb3c58f57f99176126bc8cf2bfc85` | `https://registry.npmjs.org/react/-/react-18.3.1.tgz` (`package/LICENSE`) |
