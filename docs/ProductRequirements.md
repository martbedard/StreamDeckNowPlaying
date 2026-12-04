# Product requirements

Stream Deck Now Playing displays current Apple Music artwork, track, artist, album and playback progress on Stream Deck +. Two adjacent owner-assigned actions form one dark 400 × 100 composition. Either action remains readable at 200 × 100. Dials 1 and 2 retain their existing functions.

The primary dial rotates for previous and next track. The companion dial rotates to seek in five-second increments by default. Press either dial to toggle playback or tap either touch region to open Apple Music. Large pause bars blink slowly while playback is paused. Track data and artwork come from the local Music app. Missing data, stopped playback and Automation errors need clear, distinct states.

Initial delivery targets Apple Silicon on macOS. It requires no backend, account beyond normal Apple Music use, telemetry, or external artwork lookup. Distribution and minimum OS claims depend on documented compatibility evidence. The full requirements and release gates are in [issue #1](https://github.com/martbedard/StreamDeckNowPlaying/issues/1).
