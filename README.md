# Stream Deck Now Playing

Show Apple Music artwork, track details and playback progress on a Stream Deck +. Use one dial for a compact display or two adjacent dials for a continuous display. Both dials can control playback.

![Synthetic dual-dial preview showing artwork, Éclats de lumière, artist, album and progress](previews/dual.png)

## Project profile

- **Platforms:** macOS (Stream Deck +)
- **Languages:** TypeScript, AppleScript, JavaScript, HTML
- **AI provider:** Codex

## Requirements

- An Apple Silicon Mac running macOS 13.5 or later
- A Stream Deck + and the Stream Deck app 7.1 or later
- Node.js 24 and npm to build the installer

These are the minimum requirements. See the [project status](docs/ProjectStatus.md) for the versions tested and the remaining device checks.

## Build and install

Use an ARM64 installation of Node.js 24 in Terminal, then run the following commands.

```sh
git clone https://github.com/martbedard/StreamDeckNowPlaying.git
cd StreamDeckNowPlaying
npm ci
npm run package
open dist/com.martbedard.streamdecknowplaying.streamDeckPlugin
```

Confirm installation in the Stream Deck app. If you already linked a development build, follow the [packaged install and upgrade instructions](docs/Development.md#packaged-install-and-upgrade).

## Set up the dials

1. In the Stream Deck app, select your Stream Deck + and open the **Dials** tab.
2. Under **Stream Deck Now Playing**, drag **Now Playing** to dial 3 and **Now Playing Companion** to dial 4. For a compact display, assign either action to a single dial.
3. Start playing a track in Music. Allow the Music connection if macOS asks for Automation access. If the display shows **Permission Required**, check the [Automation troubleshooting steps](docs/Troubleshooting.md).

## Controls and settings

| Action | Rotate clockwise / counterclockwise | Press | Tap |
|---|---|---|---|
| Now Playing | Next / previous track | Play / pause | Open Apple Music |
| Now Playing Companion | Seek forward / backward | Play / pause | Open Apple Music |

Seek defaults to five seconds per tick. The primary action's Property Inspector controls the paired display, including album, progress, times, artwork tint and the alignment test. Edit the companion's seek increment in its inspector.

Track data and available artwork come directly from Music over macOS Automation. The plugin keeps a small artwork cache in memory and collects no listening history. Available details, artwork and seeking depend on the track.

## Development

See the [development guide](docs/Development.md) for linking a local build, running tests and packaging updates. The [architecture](docs/Architecture.md) explains how the Music provider, renderer and Stream Deck SDK fit together. The [testing guide](docs/Testing.md) covers the physical acceptance checks.

[Changelog](CHANGELOG.md) · [Synthetic preview gallery](previews/gallery.png)
