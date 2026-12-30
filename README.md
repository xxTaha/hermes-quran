<p align="center">
  <img src="docs/images/quran.svg" width="100%" alt="Quran for Hermes Desktop">
</p>

<p align="center"><strong>Listen to the Quran while you work in Hermes.</strong></p>

<p align="center">
  <a href="https://xxtaha.github.io/hermes-quran/install.html"><img alt="Install with Hermes" src="docs/images/install.svg"></a>
  <a href="https://github.com/xxTaha/hermes-quran/releases/latest/download/plugin.js"><img alt="Download plugin.js" src="docs/images/download.svg"></a>
  <a href="https://github.com/xxTaha/hermes-quran/actions/workflows/checks.yml"><img alt="Plugin checks" src="https://github.com/xxTaha/hermes-quran/actions/workflows/checks.yml/badge.svg?branch=main"></a>
  <a href="CHANGELOG.md"><img alt="v1.0.2" src="docs/images/version.svg"></a>
  <a href="LICENSE"><img alt="MIT" src="docs/images/mit.svg"></a>
</p>

<p align="center"><a href="README.ar.md">العربية</a> &nbsp; · &nbsp; <a href="#install">Install</a> &nbsp; · &nbsp; <a href="#memorize">Memorize</a> &nbsp; · &nbsp; <a href="docs/guide.md">User guide</a> &nbsp; · &nbsp; <a href="SOURCES.md">Sources</a></p>

<p align="center"><img src="docs/images/mini-player.gif" width="848" alt="Opening the mini player from the bottom bar and starting recitation during a chat"></p>

<p align="center">Click <strong>Quran</strong> in the bottom bar, then press <strong>Play</strong>. Hide the mini player and the recitation continues.</p>

## Why I built this

Honestly, I always meant to open YouTube and put on a Quran recitation when I sat down to work. More often than not, I’d get caught up in what I was doing and forget.

A while back, I came across a similar idea, the Radio plugin for Hermes Agent, and it got me thinking. Since I already use Hermes Agent heavily for hours at a time, why not build a Quran plugin so I can start listening at the press of a button, with zero hassle?

Ramadan was just around the corner when I built this plugin. I hope this benefits others as well and becomes a source of reward for everyone, Insha'Allah.

## Install

One file includes the complete Arabic text. Streaming requires an internet connection.

**[Install with Hermes](https://xxtaha.github.io/hermes-quran/install.html)** opens a request to install from GitHub. Review the source, select the Desktop plugin and confirm. If Hermes does not open, go to **Capabilities → Plugins → Install from Git** and enter `xxTaha/hermes-quran`.

**Manual installation** is an alternative. Use only one installation method.

1. Download [plugin.js from the latest release](https://github.com/xxTaha/hermes-quran/releases/latest/download/plugin.js), or use **Code → Download ZIP** and extract it.
2. With Hermes Desktop closed, put the file at `~/.hermes/desktop-plugins/quran/plugin.js`. Create the `quran` folder if needed. If you use a custom Hermes home, start there instead of `~/.hermes`.
3. Reopen Hermes Desktop and select **Quran**. Choose **EN** at the top for English.

<details>
<summary>Install from Terminal on macOS or Linux</summary>

From the extracted folder on macOS or Linux, these commands perform step 2 for a new installation. They stop if the folder already exists.

```sh
mkdir -p "$HOME/.hermes/desktop-plugins" &&
mkdir "$HOME/.hermes/desktop-plugins/quran" &&
cp desktop/plugin.js "$HOME/.hermes/desktop-plugins/quran/plugin.js"
```

</details>

No build, API key or separate account is required. [Update, remove or troubleshoot](docs/guide.md#installation-help).

<details>
<summary>Compatibility with older Desktop builds</summary>

You need Hermes Desktop with support for [large disk plugins](https://github.com/NousResearch/hermes-agent/blob/main/apps/desktop/src/contrib/runtime-loader.ts). The file is about 2.0 MB because it includes all 114 surahs. Older builds with a 512 KiB limit need an update.

</details>

## Listen

**While typing in Hermes**, press <kbd>⌘ Shift P</kbd> to play or pause and <kbd>⌘ Shift O</kbd> to show or hide the mini player. On Windows and Linux, use <kbd>Ctrl</kbd> instead of <kbd>⌘</kbd>. These shortcuts require the Git build and a version of Hermes Desktop that supports plugin keybindings.

Choose from six reciters, adjust playback speed from 0.75× to 2×, or set a sleep timer. Open **Sakina** for a full-screen player. When you return, press **Play** to resume where you paused.

![Arabic player in dark mode with Al-Baqarah selected and the moon on the playback dial](docs/images/player.jpg)

<p align="center"><sub>Arabic interface in dark mode. Playback times are simulated.</sub></p>

**Browse by feeling.** Explore 64 listening suggestions across ten themes. The [reference list](docs/feelings-sources.md) explains how each passage was selected. These are prompts for reflection, not religious rulings or medical advice.

## Read offline

Read all 114 surahs offline, adjust the text size and return to your last reading position. The plugin checks the bundled text before displaying it.

![English interface in light mode with Al-Fatihah open in the Arabic Mushaf](docs/images/mushaf.jpg)

## Memorize

You can repeat a single ayah or a range of ayahs. Try it with **Surah Al-Ikhlas**.

1. Search for **112**, select **Al-Ikhlas** and press **Play**.
2. Open **Mushaf** and choose **Memorize**.
3. Select ayahs **1–4**, set the loop to repeat **3 times** and press **Start loop**.

Highlighting, jumping to an ayah and repeating a passage require timing data for the selected recording.

## Privacy and sources

Hermes stores your preferences locally, along with your reading and listening positions. Your selected feeling is held in memory and cleared when you switch tabs or unload the plugin. Source links open in your browser when you select them. The plugin uses no ads, analytics, credentials, shell commands or background services.

Audio requires internet access. [MP3Quran](https://www.mp3quran.net/) and its streaming servers receive requests for the catalogue, recordings and timings. These can reveal your IP address and the reciter, surah or ayah range requested. No recordings are bundled.

The Arabic text comes from [Tanzil Project](https://tanzil.net/) (Simple 1.1), reproduced verbatim under [Tanzil’s terms](https://tanzil.net/docs/text_license). The [MIT license](LICENSE) covers original code. See [credits](SOURCES.md) and [third-party notices](THIRD_PARTY_NOTICES.md).

## Help and contributions

[Report a problem](https://github.com/xxTaha/hermes-quran/issues/new/choose) in Arabic or English. For a text or timing issue, include the surah, ayah number and reciter. [Development and testing](CONTRIBUTING.md) · [Release notes](CHANGELOG.md)

An independent community plugin for Hermes Desktop.
