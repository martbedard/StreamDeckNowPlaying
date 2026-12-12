# Acceptance tests

## First physical test

On December 4, the owner confirmed both actions were listed in the Dials tab, the plugin appeared on the physical strip and the Music paused state was displayed. The center seam, the full gesture test and the media-source matrix remain open.

Use the [development link](Development.md#development-link) or the [packaged installation](Development.md#packaged-install-and-upgrade). Use the two rightmost dials on a page where dials 3 and 4 can be assigned. Leave dials 1 and 2 and all keys as configured.

1. For an alignment-only test, quit Music if it is running. In the Stream Deck app, select the Stream Deck + and open the **Dials** tab at the top right. Search for **Now Playing**. Verify that the **Stream Deck Now Playing** category shows both actions. [Elgato dial setup](https://help.elgato.com/hc/en-us/articles/10715833118989-Elgato-Stream-Deck-Dials-Introduction)
2. Assign **Now Playing** to dial 3. Verify that it fills its own 200 × 100 region. Select the action and turn on **Show alignment test**. Expect a standalone gradient, diagonal, centered lettering and a small yellow marker.
3. Assign **Now Playing Companion** to dial 4 immediately to the right of the primary. Keep pairing enabled and leave both group fields blank. Expect the [400 × 100 alignment pattern](../previews/alignment-dual.png) spanning dials 3 and 4. Check whether the diagonal, rectangle, ellipse, gradient and lettering align at the center. Record clipping, vertical offset, visible gap and whether one side noticeably updates first. Send a photo of the two regions if convenient.
4. Rotate each dial in both directions, press and release each dial, then tap and hold each touch region. Expect the marker to move and the label to identify the side and event. On release, the release label replaces the press label. Wait for each event long enough to see it before issuing the next.
5. Remove the companion from dial 4 or switch to a page that has only the primary. Expect a full standalone graphic on the primary. Restore the companion and expect a paired graphic again. Check that the existing volume and playback dials still work.

## Live Music

On December 12, the owner reported working playback details and a missing cover on the physical strip. A temporary read-only probe in the linked plugin saw a playing URL track with a usable ID and zero artwork entries. Music returned errors for both artwork properties, and a library lookup by the same ID yielded no readable cover. The standalone diagnostic timed out before the artwork request. The owner saw the cover return after further track changes. If a cover is missing again, leave the same track playing for several polls and record whether the cover arrives without a track change. Unit coverage verifies recovery when a cover becomes available after a missing result and a failed read.

1. Start a known catalog track in Music. Turn off **Show alignment test** on the primary. Allow the Music connection if prompted. Record the sender macOS names, and confirm that title, artist and any available album, artwork, elapsed and duration correspond with Music.
2. Press each dial. Confirm playback toggles once per press and progress freezes during pause. The upper-right pause bars should blink slowly while the rest of the display stays steady. Resume playback and confirm the bars disappear. From another app, tap each touch region separately and confirm either brings Music forward. Rotate the primary both directions. A quick burst should skip once. Rotate the companion two ticks clockwise and then one tick counterclockwise. Expect about +10 seconds and then −5 seconds on a seekable track with the default step.
3. Try locally imported music, downloaded subscription content, a catalog track outside the library, a playlist, and a live station where available. From a real Terminal session, run `npm run diagnose` on each type and record field availability separately from the plugin results. A live station with no known duration should have no progress bar. A missing cover should be replaced as soon as the next known track arrives.
4. Switch pages and profiles, reconnect the deck, sleep and wake the Mac, then quit and reopen Music. Confirm recovery and that the old track or artwork does not persist. Restart Stream Deck when convenient and check action assignments.
5. If desired, deny the test sender's Music permission during a controlled test, check **Permission Required**, then restore its Music switch under Automation. Keep existing unrelated Automation settings as configured.
6. In Activity Monitor, sample the plugin Node process and its short-lived `osascript` children for at least 30 seconds while playing, paused and with both actions hidden. Record CPU and memory separately from Stream Deck and Music.
7. Install the local package through Stream Deck. For the upgrade test, install a newer version of the same UUID and verify that the two assigned actions and their per-action settings persist.

## Automated coverage

`npm test` exercises parsing, capability gates, clock math, cache behavior, cancellation, command reconciliation, dial bursts, seek accumulation, grouping, Unicode and exact image crops. `npm run test:integration` uses the extracted installer with a synthetic AppleScript fixture and the Stream Deck host protocol. The physical tests above verify the actual app, TCC sender, optical alignment and real Music content.

Before the first source publication on December 4, 2026, a clean dependency install on ARM64 Node 24.23.0 passed typechecking, lint, 23 unit tests, AppleScript compilation, the build, manifest validation, preview generation, packaging, archive integrity and two packaged integration tests. Physical installation and upgrade remain open.

On December 12, the artwork retry build passed a clean dependency install, typechecking, lint, 24 unit tests, the build, manifest validation, synthetic preview generation, packaging, archive integrity and two simulated packaged integration tests on ARM64 Node 24.22.1. The Stream Deck app log confirmed that the linked plugin reloaded and connected. The owner confirmed the intermittent cover loss happened at a track change. Physical confirmation of recovery on the same track with the new build is pending.

## Settings regression on device

With 0.1.1 or later installed or linked, toggle **Show alignment test** on dial 3 and expect both paired regions to redraw. Turn it off and try **Tint background from artwork** on dial 3 while Music shows a colored cover. On dial 4, set **Seek per tick** to 15 seconds, switch away and back, and check the saved selection and the actual seek distance on a supported track.
