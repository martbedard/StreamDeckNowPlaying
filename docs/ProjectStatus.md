# Project status

**0.1.1 local build · December 4, 2026**

The source, tests, previews and documentation are on `codex/stream-deck-now-playing`. The official Elgato package lives in `dist/`. The expected GitHub origin is public and empty. All work stayed local.

| Milestone | Status |
|---|---|
| M0 — Scaffold | Complete. Verified checkout, SDK and runtime floors, and saved local checkpoints. |
| M1 — Spikes | Alignment test and Music diagnostic implemented. Loopback package test passed. Stream Deck 7.6.1 provisioned Node 24.22.1 and the linked plugin connected. The owner confirmed visible output on the physical strip. The center seam and full gesture test are pending. |
| M2 — Display | Paired and standalone display, mock and Music providers, artwork and missing-data states implemented. The owner observed the Music paused state on the physical display. Per-source metadata and artwork checks remain open. |
| M3 — Controls | Default transport, artwork/progress timing, seek and interaction handling implemented. Tested with fixtures. Music command behavior on device remains open. |
| M4 — Visual polish | Dark views, optional art tint, CoreText typography, grapheme-safe truncation and synthetic previews generated. Physical typography and the center seam remain open. |
| M5 — Settings and reliability | Property Inspector, validation, bounded work, simulated page/reconnect and privacy-safe diagnostics implemented. GitHub Actions is configured, with its first remote run pending publication. |
| M6 — Distribution | Official local package validated. First packaged install, upgrade, signing evaluation and owner acceptance remain open. |
| M7 — Future | Additional macOS players and public distribution are deferred. |

Version 0.1.1 fixes settings writes by using the Property Inspector registration ID. It increases the paired pause label from 10 to 17 pixels and extends the artwork tint across the display. The synthetic inspector and package tests cover settings transport and redrawing both dials. The owner can verify saves on the installed device by toggling alignment and selecting a seek increment, then switching actions and reopening the inspector.

Local checks used ARM64 Node 24.23.0 and include 21 deterministic tests, two package integration tests, strict typechecking, lint, official manifest validation and archive integrity. The Stream Deck app log confirms the linked 0.1.1 plugin reloaded and connected after the targeted restart. Physical verification of the updated settings and display is pending.

Resource sampling during synthetic paired playback measured about 1.8% of one core and 98 MiB RSS for the plugin process. After the actions disappeared it sent no feedback and had no measured CPU activity over the sample. These figures exclude the Music and `osascript` processes. Measure the actual chain during the [physical acceptance checks](Testing.md).

Resume from [Morning review](MorningReview.md). Keep open device and live Music tests unchecked until observed.
