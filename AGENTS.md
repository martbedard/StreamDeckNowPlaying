# StreamDeckNowPlaying

[GitHub issue #1](https://github.com/martbedard/StreamDeckNowPlaying/issues/1) specifies the original project. Start each session with [ProjectStatus](docs/ProjectStatus.md), [Architecture](docs/Architecture.md) and [TechnicalInvestigation](docs/TechnicalInvestigation.md).

Build a local-first Apple Music Now Playing display for Stream Deck + on macOS and Apple Silicon. The owner assigns our encoder actions to dials 3 and 4. Preserve unrelated controls and profiles. Keep provider logic outside the SDK adapter and renderer. Render a shared 400 × 100 image for paired 200 × 100 regions and support either action on its own. Use the official SDK and public macOS automation interfaces.

Use English for code, UI, documentation and commits. Use the existing repository and origin `https://github.com/martbedard/StreamDeckNowPlaying.git`. Prefer focused local checkpoints and keep the lockfile current. Public pushes, releases, changes to repository visibility and licensing decisions require owner authorization. Never log track metadata or artwork or commit personal data, credentials or machine-specific paths.

Run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run validate`, `npm run preview`, `npm run package` and `npm run test:integration` as applicable. Keep mock, simulated SDK, and physical results distinct. Record actual findings and pending owner steps in the status and testing documentation after meaningful changes.
