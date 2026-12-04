# Technical investigation

## Environment and compatibility

| Item | Observed |
|---|---|
| Target Mac | Apple Silicon (ARM64), macOS 27.2 build 26B123 |
| Installed software | Stream Deck 7.6.1 and Music 1.7.2 |
| Development runtime | Host Node 25.8.2 and npm 11.11.1. Verification used a separate ARM64 Node 24.23.0. |
| Elgato toolchain | SDK 3.0.6, CLI 1.10.6 and manifest SDKVersion 2 |
| Manifest floors | Stream Deck 7.1 and macOS 13.5. The tested Node 24 binary reports macOS 13.5 under `otool`. The bundled renderer reports macOS 11.0 and is ARM64. |
| Repository | GitHub connector confirmed public visibility. A read-only Git request reached origin and returned no HEAD for the empty repository. The local checkpoint branch is `codex/stream-deck-now-playing`. |

[Elgato setup and prerequisites](https://docs.elgato.com/streamdeck/sdk/introduction/getting-started/) · [Node.js 24 platform minimums](https://github.com/nodejs/node/blob/v24.x/BUILDING.md#platform-list)

## Spike A — encoder rendering

**Observed.** Elgato documents one 200 × 100 layout canvas per Stream Deck + dial and PNG data-URI values for pixmaps. SDK types and implementation confirm per-action feedback, coordinates, IDs, rotation, press, release, touch, visibility and settings. Its manifest encoder layout can specify the single 200 × 100 pixmap directly. `setFeedbackLayout()` is available for runtime changes. [Dials](https://docs.elgato.com/streamdeck/sdk/guides/dials/) · [Layouts](https://docs.elgato.com/streamdeck/sdk/references/layouts/) · [Plugin protocol](https://docs.elgato.com/streamdeck/sdk/references/websocket/plugin/)

The mock host received the expected PNG payloads from the packaged plugin and drove both contexts through appearance, disappearance and reconnection. The recombined halves match the 400 × 100 source pixel for pixel. On November 30, the CLI confirmed the development link. Stream Deck refused a targeted restart while developer mode was off, although the CLI reported success. On December 4, the app log recorded a successful Node 24 download and connection of the linked plugin. The installed runtime directory identifies the version as 24.22.1. The encoder actions are listed in the **Dials** tab for Stream Deck +. [Elgato dial setup](https://help.elgato.com/hc/en-us/articles/10715833118989-Elgato-Stream-Deck-Dials-Introduction)

**Pending.** Verify screen alignment, margins, clipping, gestures, latency, physical legibility and whether one side can visibly update first. The SDK sends two independently targeted feedback messages. The 400 × 100 composition is coordinated in software.

**Settings follow-up.** In the first device test, Stream Deck logged that it rejected `setSettings` writes from the dial context. The inspector now sends settings with the ID used to register its WebSocket. Incoming `didReceiveSettings` events still match the assigned dial context. The shipped inspector script has regression coverage for both contexts, and the package test checks that enabling alignment redraws both dials. [Property Inspector client implementation](https://github.com/GeekyEggo/sdpi-components/blob/main/src/stream-deck/stream-deck-client.ts)

## Spike B — Music

**Observed.** `sdef` on the installed Music app lists state, current track, persistent ID, database ID, position, duration, raw artwork, live stream title and transport commands. `osacompile` compiled the bundled script. In the restricted executor, the read-only diagnostic exercised `notRunning` and returned no metadata. Separate app-state checks in the signed-in session found Music and Stream Deck both running. The restricted result therefore exercises a fallback under that environment.

A non-prompting Apple Events preflight in the signed-in session returned `-1744` for this execution context, meaning user consent would be required. That preflight establishes neither Terminal approval nor approval for the Stream Deck plugin sender. The mock host integration exercised the packaged runner with an actual `osascript` subprocess that returned synthetic JSON and raw PNG. No live metadata or commands were exercised overnight.

**Pending.** Run Terminal and Stream Deck checks separately with consent. Compare local, downloaded, streaming, playlist and live sources. Artwork for a track requires a real ID and a supported format. JPEG, PNG, GIF and WebP are accepted from the original descriptor bytes. Other or corrupt bytes fall back to the local illustration. Track-level seek availability is inferred from known position and duration and is confirmed only when Music accepts a seek.

## Spike C — alternatives reviewed

- Apple documents `ApplicationMusicPlayer` on macOS as a player for the integrating app. `SystemMusicPlayer` shares some Music app playback state on its documented platforms, which exclude native macOS. Neither provides the needed native playback feed for this project. [ApplicationMusicPlayer](https://developer.apple.com/documentation/musickit/applicationmusicplayer) · [SystemMusicPlayer](https://developer.apple.com/documentation/musickit/systemmusicplayer)
- The MIT-declared Kelch project has an SDK 2.1, `node-nowplaying`, and Sharp dependency stack with a native postinstall step. Its README gives a Stream Deck 6.7 floor and documents encoder pairing and system-provided cover availability. The source layout and package indicate a system-wide, native binding approach. This project retains the Music-specific documented path. [Project](https://github.com/kelchm/streamdeck-nowplaying) · [Dependency manifest](https://github.com/kelchm/streamdeck-nowplaying/blob/main/package.json)
- `mediaremote-adapter` uses a compiled helper and a private MediaRemote framework with access behavior that changed in macOS 15.4. The BSD-3-Clause repository is maintained and its release listing shows v0.9.1. Its reliance on private access makes it unsuitable for the initial plugin. [Project and compatibility notes](https://github.com/ungive/mediaremote-adapter) · [Releases](https://github.com/ungive/mediaremote-adapter/releases)
- A small Swift Apple Events helper could reuse the documented Music interface if real traces show that subprocess polling dominates. That would require its own deployment and permission attribution verification. A metadata-matched network artwork service is deferred until missing real covers and image rights can be evaluated.

## Packaging

The official CLI validated the macOS manifest and created the standard package. The extracted package contains the ARM64 Skia Node-API binary, its upstream SBOM, SDK dependency licenses, icons, layout, inspector and AppleScript. On this Mac, `codesign --verify` accepted the bundled addon. Packaged installation, signing and Gatekeeper behavior on a clean Mac remain release checks.
