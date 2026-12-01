# Development

Use an Apple Silicon Mac, Node.js 24 and Stream Deck 7.1+. Stream Deck manages its own Node runtime from its supported releases. The npm runtime and dependencies are for development and verification. The plugin bundle includes its JavaScript, native image renderer, AppleScript, layout, icons and inspector. [Elgato plugin environment](https://docs.elgato.com/streamdeck/sdk/introduction/plugin-environment/)

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run validate
npm run preview
npm run package
npm run test:integration
```

`test:integration` starts a localhost WebSocket server, unpacks the installer into a temporary folder and uses a synthetic AppleScript fixture there. It requires Apple Silicon Node 24 and loopback networking. The package is in `dist/com.martbedard.streamdecknowplaying.streamDeckPlugin`. Preview images go to `previews/`.

## Development link

```sh
npm run build
npx --no-install streamdeck dev
npx --no-install streamdeck link com.martbedard.streamdecknowplaying.sdPlugin
npx --no-install streamdeck list
npx --no-install streamdeck restart com.martbedard.streamdecknowplaying
```

If the dev link is already listed and points to this checkout, skip the link command. The targeted restart requires developer mode. Reopen Stream Deck if the current app session does not pick up the preference or newly linked plugin. Use `npm run dev` to rebuild on source edits, or `npm run dev -- --restart` for targeted plugin restarts after successful rebuilds. [Elgato CLI](https://docs.elgato.com/streamdeck/cli/intro/)

## Packaged install and upgrade

If switching from a development link, run `npx --no-install streamdeck unlink com.martbedard.streamdecknowplaying` for this UUID first. Open the generated `.streamDeckPlugin` and follow Stream Deck's install prompts. Upgrade a packaged installation by opening a later version with the same UUID. Confirm existing dial assignments and settings through the [upgrade acceptance test](Testing.md). Keep the generated installer out of Git.

On first use Stream Deck may provision its Node 24 runtime. The plugin itself reads data locally. The installer includes the renderer's Apple Silicon Node-API binary and its SBOM. Package signing, first install on a clean host and upgrade behavior remain physical release checks.
