# Morning review

## Executive summary

Stream Deck Now Playing 0.1.0 is built and packaged on the local branch `codex/stream-deck-now-playing`. An extracted package registered with a simulated Stream Deck host and sent matching PNG halves through the official SDK. Physical optical alignment, the real Stream Deck plugin process and live Music Automation are the next acceptance gates.

## Completed work

- Implemented primary and companion encoder actions for a shared 400 × 100 composition, with a full 200 × 100 display when either is alone.
- Implemented Music metadata and artwork queries, playback controls, seeking, progress and missing-data states behind a normalized provider. Added the synthetic provider, alignment test and Property Inspector.
- Generated the local installer and deterministic previews. Added automated macOS CI, tests, a read-only diagnostic and project documentation. Saved local Git checkpoints. GitHub is public and the source remains local.

## Technical discoveries and decisions

- Elgato gives each dial one 200 × 100 pixmap canvas. The two slices reconstruct the same source image exactly. Each update travels in its own SDK message, so the physical seam, scaling and simultaneous appearance need direct observation. [Elgato layout reference](https://docs.elgato.com/streamdeck/sdk/references/layouts/)
- Music's installed scripting dictionary exposes the required API surface. Apple Events preflight returned `-1744` without prompting, so live metadata and playback controls remain unverified for Terminal and Stream Deck. Implemented bounded AppleScript subprocess calls and a local artwork cache instead of a private system provider. See [technical findings](TechnicalInvestigation.md).
- Paired actions use explicit primary/companion roles and visible, adjacent coordinates on one device. The primary inspector owns paired display options. Dark styling is the default and artwork tint is optional.
- The manifest floor is macOS 13.5, matching the inspected Node 24 binary, and Stream Deck 7.1, matching Elgato's Node 24 support. Local tools ran on macOS 27.2 ARM64. [Node.js platform list](https://github.com/nodejs/node/blob/v24.x/BUILDING.md#platform-list) · [Elgato setup](https://docs.elgato.com/streamdeck/sdk/introduction/getting-started/)

## Actual results

| Check | Result |
|---|---|
| Clean dependency install, strict typecheck, ESLint, build and watch rebuild | Passed with ARM64 Node 24.23.0 |
| Deterministic tests | 18 passed |
| Packaged-plugin integration | 2 passed. Covered registration, encoder events, paired PNG output, page changes, reconnect, settings, synthetic artwork, host shutdown and cancellation of a running AppleScript process. |
| macOS AppleScript | Compiled successfully. The restricted diagnostic exercised the no-running-app fallback. Separate signed-in preflight found Music running and awaiting consent in the execution context. |
| Elgato validation, packaging, ZIP integrity | Passed. The standard installer is `dist/com.martbedard.streamdecknowplaying.streamDeckPlugin`, about 13 MiB. |
| Development link | Elgato CLI created the expected symlink. Stream Deck logged that it refused the targeted restart because developer mode is off. No app-hosted Node 24 process was observed. |
| Physical strip, Music playback, packaged install and upgrade | Pending. |

### Synthetic resource sample

Three 10-second samples measured the packaged Node process using a loopback host and synthetic AppleScript. CPU is percentage of one core. Music and `osascript` CPU and memory are outside these numbers.

| State | CPU | RSS | Feedback messages |
|---|---:|---:|---:|
| Before either action appeared | 0.2% | 76.0 MiB | 0 |
| Paired and playing | 1.8% | 98.3 MiB | 18 |
| Both actions hidden after playback | 0.0% | 92.0 MiB | 0 |

CoreText reduced the paired sample from about 152 MiB to 98 MiB. The installed app and real Music process chain still need sampling.

## Previews

![Synthetic Now Playing display](../previews/dual.png)

- [All states](../previews/gallery.png) · [Enlarged](../previews/enlarged.png) · [Standalone](../previews/single.png)
- [Paired image](../previews/dual.png) · [Left slice](../previews/left.png) · [Right slice](../previews/right.png)
- [Alignment graphic](../previews/alignment-dual.png) · [Left alignment slice](../previews/alignment-left.png) · [Right alignment slice](../previews/alignment-right.png)

## First physical Stream Deck test

1. For the existing link, enable developer mode with `npx --no-install streamdeck dev`, reopen Stream Deck if needed, and run `npx --no-install streamdeck restart com.martbedard.streamdecknowplaying`. Alternatively follow [Packaged install](Development.md#packaged-install-and-upgrade).
2. Quit Music for the alignment-only pass. In the Stream Deck + dial editor, drag **Now Playing** to dial 3. Confirm a full standalone display in that region. Toggle **Show alignment test** in its inspector.
3. Drag **Now Playing Companion** to dial 4, with pairing enabled on both and group fields blank. Expect the gradient, diagonal, rectangle, ellipse and **ALIGNMENT** text to cross the seam. Check for a gap, crop, offset, brightness change or visible delay. A photo of the two regions is enough for initial alignment review.
4. Rotate, press and release, then tap both dials. Expect the yellow marker and event label to respond. Remove the companion and verify a full standalone graphic returns on dial 3. Restore it and check that the original actions on dials 1 and 2 still work.
5. Start a catalog song in Music and switch off **Show alignment test**. Allow Music Automation for the sender macOS names if prompted. Compare the art and metadata with Music, then verify play/pause, previous/next and a five-second seek using the [acceptance checklist](Testing.md).

## Remaining blockers and owner input

- The first physical test needs the owner to assign the actions to dials 3 and 4 and observe the strip. Please record the seam and any clipping or latency.
- Live tests need the owner's Automation decision. Capture the sender macOS names for the Stream Deck and Terminal contexts separately. The read-only diagnostic reports field availability without recording listening data.
- Package installation and upgrade require a real Stream Deck session. Public synchronization and licensing remain owner decisions.

## Recommended next steps

Run the alignment test first, then live Music across local, downloaded, catalog, playlist and live radio examples. Address observed artwork or transport failures and measure real resource use before declaring 0.1.x usable. Use the package to test a clean install and retain the same UUIDs for a later upgrade.
