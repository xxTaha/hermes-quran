# Release notes

## 1.0.4

- Register media keys when recitation starts. Leave other players’ media sessions alone when selecting a surah or unloading Quran.
- Retry the dark player artwork on the next mount after a temporary canvas failure.
- Draw the mini player waveform and volume rail on first open even when both browser observers are unavailable.
- Consolidate related source modules and remove unused CSS variables.

## 1.0.3

- Add two rebindable Hermes Desktop shortcuts for playback and the mini player. Toggling the mini player from chat keeps the draft selection in place.
- Show the mini player in both READMEs with localized GIFs, refresh the Mushaf screenshot and clarify the memorization steps.

## 1.0.2

- Add a Desktop plugin manifest for installation from Git and catalog review.
- Use the SDK search field class and popover theme variables for the existing light and dark palettes.
- Add an Install with Hermes button beside the direct download in both READMEs.

## 1.0.1

- Dark mode uses a charcoal background and silver selection highlights.
- The player and sleep timer now follow the audio when a surah repeats.
- Starting a memorization loop from paused audio pauses the other Hermes window.
- Saved listening times now belong to the selected reciter and surah. Existing positions remain readable.

## 1.0.0 — 2026-12-29

- Read all 114 surahs offline with adjustable type and a saved reading position.
- Stream six reciters through MP3Quran. Adjust the speed, set a sleep timer and resume paused audio.
- Follow the recitation in the Mushaf and loop an ayah range when timing data is available.
- Switch between Arabic and English, light and dark themes, or full-screen Sakina mode.
- Browse [64 listening suggestions](docs/feelings-sources.md) across ten themes.
- Procedural lunar artwork (no external images bundled), multi-window playback coordination, and modular development layout.

Audio needs an internet connection. Live radio and offline audio downloads are outside this release.
