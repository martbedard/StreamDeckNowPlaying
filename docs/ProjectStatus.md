# Project status

**0.1.2 local build · December 4, 2026**

The GitHub repository contains the source, tests, synthetic previews and documentation. Build the installer from source with `npm run package`. The generated package lives in `dist/`.

| Milestone | Status |
|---|---|
| M0 — Scaffold | Complete. Verified checkout, SDK and runtime floors, and saved local checkpoints. |
| M1 — Spikes | Alignment test and Music diagnostic implemented. Loopback package test passed. Stream Deck 7.6.1 provisioned Node 24.22.1 and the linked plugin connected. The owner confirmed visible output on the physical strip. The center seam and full gesture test are pending. |
| M2 — Display | Paired and standalone display, mock and Music providers, artwork and missing-data states implemented. The owner observed the Music paused state on the physical display. Per-source metadata and artwork checks remain open. |
| M3 — Controls | Default transport, artwork/progress timing, seek and interaction handling implemented. Tested with fixtures. Music command behavior on device remains open. |
| M4 — Visual polish | Dark views, optional art tint, CoreText typography, grapheme-safe truncation and synthetic previews generated. Physical typography and the center seam remain open. |
| M5 — Settings and reliability | Property Inspector, validation, bounded work, simulated page/reconnect and privacy-safe diagnostics implemented. The macOS GitHub Actions workflow runs on pushes to `main` and pull requests. |
| M6 — Distribution | Official local package validated. First packaged install, upgrade, signing evaluation and owner acceptance remain open. |
| M7 — Future | Additional macOS players and public distribution are deferred. |

The owner reported that the 0.1.1 settings fix worked on the device. Version 0.1.2 makes either touch region open Music. It replaces the pause label with larger bars that blink using the standard SDK feedback updates. The blink runs only while a paused track is visible.

On December 12, the owner reported a missing cover during otherwise working playback. The linked plugin confirmed that Music supplied a track ID but exposed zero artwork entries for the playing URL track. The owner reported that the cover returned after further track changes. The plugin now retries missing covers while the same track remains visible. Recovery on the physical strip without a track change is pending. See [Live Music](Testing.md#live-music).

Local checks used ARM64 Node 24.23.0 and passed strict typechecking, lint, official manifest validation, 23 unit tests, two package integration tests and archive integrity. The Stream Deck app log confirms the linked 0.1.2 plugin reloaded and connected. Physical verification of the new tap behavior and pause symbol is pending.

Resource sampling during synthetic paired playback measured about 1.8% of one core and 98 MiB RSS for the plugin process. After the actions disappeared it sent no feedback and had no measured CPU activity over the sample. These figures exclude the Music and `osascript` processes. Measure the actual chain during the [physical acceptance checks](Testing.md).

Resume from [Morning review](MorningReview.md). Keep open device and live Music tests unchecked until observed.
