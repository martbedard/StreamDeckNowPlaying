# Stream Deck Now Playing

An Apple Music display and controller for Stream Deck + on Apple Silicon. Use one dial for a compact display, or put the companion on the adjacent dial for artwork, track details and playback progress across two regions.

![Synthetic dual-dial preview showing artwork, Éclats de lumière, artist, album and progress](previews/dual.png)

## Install the local 0.1.2 build

Use Stream Deck 7.1 or newer and macOS 13.5 or newer on Apple Silicon. These are dependency minimums. See [Project status](docs/ProjectStatus.md) for the tested environment and open device checks.

1. Open the `.streamDeckPlugin` file with Stream Deck and confirm installation. If using a development link, follow [Development](docs/Development.md).
2. In the **Stream Deck Now Playing** category, drag **Now Playing** to dial 3 and **Now Playing Companion** to dial 4. Leave the other controls as assigned. Either action also displays on its own.
3. Start playing a track in Music. If macOS asks to let the Stream Deck process control Music, allow that connection. See [Automation troubleshooting](docs/Troubleshooting.md).

| Action | Rotate clockwise / counterclockwise | Press | Tap |
|---|---|---|---|
| Now Playing | Next / previous track | Play / pause | Open Apple Music |
| Now Playing Companion | Seek forward / backward | Play / pause | Open Apple Music |

Seek defaults to five seconds per tick. The primary action's Property Inspector controls the paired display, including album, progress, times, artwork tint and the alignment test. Edit the companion's seek increment in its inspector.

Track data and available artwork come directly from Music. The plugin uses local Automation, keeps a bounded in-memory artwork cache and collects no listening history. Music content availability depends on the track and Music's scripting support.

[Morning review](docs/MorningReview.md) · [Build and install](docs/Development.md) · [Acceptance tests](docs/Testing.md) · [All synthetic previews](previews/gallery.png)
