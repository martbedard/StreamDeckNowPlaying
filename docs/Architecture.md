# Architecture

```mermaid
flowchart LR
    Music[Apple Music] <-->|Apple Events| OSA[Music.applescript]
    OSA <-->|Bounded osascript process| Provider[AppleMusicProvider]
    Mock[MockMediaProvider] <--> State[PlaybackStateService]
    Provider <--> State
    State --> Artwork[ArtworkCache]
    State --> Display[DisplayCoordinator]
    Display --> Render[NowPlayingRenderer]
    Render -->|200 × 100 PNG per assigned action| SDK[Elgato SDK]
    SDK -->|Visibility, settings and input| Display
```

- `plugin.ts` maps SDK contexts, device identifiers, coordinates, app lifecycle and dial events. Two stable encoder UUIDs share a fullscreen pixmap layout. The local Property Inspector reads and writes per-action settings over the official Stream Deck WebSocket.
- `AppleMusicProvider` uses fixed executable paths and separate arguments. It queries Music only while running, uses persistent IDs or positive database IDs when exposed, and opens Music only on explicit tap. The script checks track identity before and after reading artwork. The provider treats absent fields and unsupported commands independently.
- `PlaybackStateService` serializes metadata, artwork and command calls. It forwards fresh metadata before fetching artwork, bounds the pending command queue, aborts subprocess work when hidden and discards results from closed visibility sessions. It polls about every second during playback, every 2.5 seconds when paused or stopped, and gradually slower when unavailable. Music launch, termination and system wake trigger a refresh. Progress uses monotonic time and confirmed position.
- `ArtworkService` decodes supported bytes to a 160 × 160 square. The 12-entry LRU stores small in-memory tiles and temporary misses. Visible tracks with missing or failed artwork reads can retry on the first metadata poll after a ten-second cooldown. A new track invalidates the displayed tile until that track's image is known.
- `DisplayCoordinator` pairs a primary action with an adjacent companion on the same device and row, with the same optional group. The SDK events expose visible contexts and coordinates. A short debounce coalesces page changes, and ambiguous overlapping contexts display independently. Active groups render once per changed visual state, then crop and send their PNGs independently. The transport has no cross-context atomic update facility.
- `NowPlayingRenderer` measures native text in pixels and truncates at Unicode grapheme boundaries. It renders at 200 × 100 or 400 × 100 using a shared dark layout. The same renderer powers previews and the on-device alignment test. Skia handles graphics and CoreText handles text on macOS.
- Primary rotations skip once per burst. Companion rotations accumulate for 110 ms into a relative seek. Queued seeks retain the original track identity and are checked after command reconciliation and again within Music.
