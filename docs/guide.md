# Using Quran

[English](../README.md) · [العربية](../README.ar.md)

## Listening and practice

**Surahs** accepts Arabic or English names and surah numbers. Select a surah and use the reciter menu beneath its title. The default is Mahmoud Khalil Al-Hussary. Playback normally continues to the next surah. Choose **Repeat surah** or **No repeat** to change this. The sleep timer can stop playback after 15, 30 or 60 minutes or at the end of the current surah.

Changing the reciter starts the recording at the beginning. On reopening, a saved time applies only to the same reciter and surah. Starting playback or a practice loop in another Hermes window pauses the first window.

**Memorize** lets you set the first and last ayahs with the controls or the two markers on the dial. Pick 2, 3, 5 or continuous repetitions, then select **Start loop**. If the timing data is missing or incomplete, retry or choose another reciter.

**Mushaf** displays the Arabic text, including when you choose English for the controls. Use the font controls to resize it. With timings available, select an ayah number to seek. Page breaks depend on your window and font size.

## Keyboard shortcuts

Use these with focus on the Quran page. Input fields, buttons, dialogs and other interactive controls handle their own keys.

| Key | Action |
| --- | --- |
| Space or K | Play or pause |
| M | Mute or unmute |
| / or ⌘ F | Focus search in Surahs |
| ← or → | Seek 5 seconds, or 30 with Shift, outside the book and dial |
| [ or ] | Decrease or increase playback speed |
| N or P | Next or previous surah |

## Installation help

- **Quran is missing.** Check that the filename is `plugin.js`, not `plugin.js.txt`, and the folder is `desktop-plugins/quran` in your active Hermes home. Check whether the plugin is enabled. Reopen Desktop. An error mentioning 512 KiB means the host needs an update.
- **No sound.** Check volume and mute, then try another reciter. Reading works offline, but streaming needs access to MP3Quran and its audio hosts.
- **Only verse numbers appear.** The text integrity check needs Web Crypto. If it cannot verify the text, the reader falls back to markers. Download a fresh copy from a trusted source and check your Desktop version.
- **Update.** Quit Desktop. Keep a backup of your current plugin folder outside the plugins directory. For a single-file install, replace only `quran/plugin.js` and reopen Desktop.
- **Remove.** Quit Desktop, move the `quran` folder outside `desktop-plugins` and reopen Desktop. Local Hermes preferences may remain.
