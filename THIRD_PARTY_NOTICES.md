# Third-party content and exclusions

The [MIT license](LICENSE) applies strictly to the original plugin source code,
scripts, tests, and documentation of hermes-quran. It does NOT cover the
following third-party materials:

1. Quran Text — Tanzil Project (Creative Commons Attribution 3.0, verbatim)
   Applies to `data/tanzil/quran-simple.txt` and the generated `QT:BEGIN`..`QT:END`
   block at the end of `desktop/plugin.js`. Verbatim notice from our copy:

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

2. Audio Recitations & Metadata — MP3Quran.net (streamed externally)
   Audio streams and reciter/surah metadata are fetched directly at runtime from
   https://api.mp3quran.net/v4 and MP3Quran.net CDNs. API requests omit credentials.
   No audio files are bundled or redistributed in this repository.
   MP3Quran.net is not affiliated with and does not endorse this project.
   See [SOURCES.md](SOURCES.md) for the official rights statement and unknowns.

3. React 18.3.1 (preview-only vendor bundle)
   `preview/vendor/react.production.min.js` and
   `preview/vendor/react-dom.production.min.js` are copyright Facebook, Inc.
   and its affiliates, distributed under the MIT License for local offline
   preview only. See `preview/vendor/LICENSE-react.txt`.

See [SOURCES.md](SOURCES.md) for full provenance, URLs, review dates, and checksums.
