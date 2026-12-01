import { cp, lstat, mkdir, realpath, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath, URL } from "node:url";
import { promisify } from "node:util";
import { build, context } from "esbuild";

const uuid = "com.martbedard.streamdecknowplaying";
const root = fileURLToPath(new URL("../", import.meta.url));
const bin = new URL(`../${uuid}.sdPlugin/bin/`, import.meta.url);
const bundled = new URL("node_modules/@napi-rs/", bin);
const watch = process.argv.includes("--watch");
const restart = process.argv.includes("--restart");

if (process.platform !== "darwin" || process.arch !== "arm64") {
  throw new Error("Build on macOS with an Apple Silicon Node process.");
}
if (watch && restart) {
  const link = join(homedir(), "Library", "Application Support", "com.elgato.StreamDeck", "Plugins", `${uuid}.sdPlugin`);
  const checkoutPlugin = join(root, `${uuid}.sdPlugin`);
  const isLink = (await lstat(link).catch(() => undefined))?.isSymbolicLink();
  if (!isLink || await realpath(link) !== await realpath(checkoutPlugin)) {
    throw new Error("Link this checkout's plugin with the Stream Deck CLI before using --restart.");
  }
}

await rm(new URL("node_modules/", bin), { recursive: true, force: true });
await mkdir(bundled, { recursive: true });
for (const name of ["canvas", "canvas-darwin-arm64"]) {
  const target = new URL(`${name}/`, bundled);
  await cp(new URL(`../node_modules/@napi-rs/${name}/`, import.meta.url), target, { recursive: true });
}
// Keep the SDK license with its bundled JavaScript.
for (const name of ["@elgato/streamdeck", "@elgato/utils", "@streamdeck/core", "ws"]) {
  await cp(new URL(`../node_modules/${name}/LICENSE`, import.meta.url), new URL(`LICENSE-${name.split("/").at(-1)}.txt`, bin));
}

const options = {
  absWorkingDir: root,
  entryPoints: ["src/plugin.ts"],
  outfile: fileURLToPath(new URL("plugin.mjs", bin)),
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  external: ["@napi-rs/canvas"],
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
  logLevel: "info",
  plugins: watch && restart ? [{
    name: "restart-linked-plugin",
    setup(build) {
      build.onEnd(async (result) => {
        if (result.errors.length) return;
        try {
          await promisify(execFile)("streamdeck", ["restart", uuid], { cwd: root, timeout: 10000 });
        } catch {
          console.error("Could not restart Stream Deck Now Playing. Check the development link.");
        }
      });
    },
  }] : [],
};

if (watch) {
  const watcher = await context(options);
  await watcher.watch();
} else {
  await build(options);
}
