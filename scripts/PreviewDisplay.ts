import { mkdir, writeFile } from "node:fs/promises";
import { createCanvas, type Canvas } from "@napi-rs/canvas";
import { MockMediaProvider } from "../src/providers/MockMediaProvider.ts";
import { unavailable, type PlaybackSnapshot } from "../src/providers/MediaProvider.ts";
import { decodeArtwork } from "../src/services/ArtworkService.ts";
import { readSettings } from "../src/services/SettingsService.ts";
import { renderDisplay, renderSeamTest, splitPanels } from "../src/rendering/NowPlayingRenderer.ts";

const destination = new URL("../previews/", import.meta.url);
await mkdir(destination, { recursive: true });
const now = 10_000;
const art = createCanvas(160, 160);
const artworkContext = art.getContext("2d");
const sky = artworkContext.createLinearGradient(0, 0, 152, 160);
sky.addColorStop(0, "#242049");
sky.addColorStop(0.6, "#536392");
sky.addColorStop(1, "#f09378");
artworkContext.fillStyle = sky;
artworkContext.fillRect(0, 0, 160, 160);
artworkContext.fillStyle = "#f4b977";
artworkContext.beginPath();
artworkContext.arc(108, 52, 19, 0, Math.PI * 2);
artworkContext.fill();
for (const [color, height, phase] of [["#75689f", 104, 5], ["#4b527a", 120, 30], ["#262b46", 137, 40]] as const) {
  artworkContext.fillStyle = color;
  artworkContext.beginPath();
  artworkContext.moveTo(0, height);
  for (let x = 0; x <= 160; x += 4) {
    artworkContext.lineTo(x, height - 24 * Math.max(0, Math.sin((x + phase) / 29)) - 8 * Math.sin((x + phase) / 11));
  }
  artworkContext.lineTo(160, 160);
  artworkContext.lineTo(0, 160);
  artworkContext.fill();
}
for (const [x, y] of [[31, 29], [78, 22], [119, 17], [142, 32], [49, 45]] as const) {
  artworkContext.fillStyle = "#dcd5ec";
  artworkContext.fillRect(x, y, 1.5, 1.5);
}

const track = { id: "night", title: "Éclats de lumière", artist: "Margot Vale & Sora", album: "Blue Atlas", duration: 236 };
const playing: PlaybackSnapshot = { state: "playing", track, position: 102, capturedAt: now, capabilities: { artwork: true } };
const cases: Record<string, PlaybackSnapshot> = {
  playing,
  paused: { ...playing, state: "paused" },
  "artwork tint": playing,
  unicode: { ...playing, track: { ...track, title: "東京の夜 🌙 · Über den Wolken und weiter bis zum Horizont", artist: "Zoë, Sōra & Émile", album: "Le temps des constellations et des longues nuits d’hiver" } },
  "no-artwork": { ...playing, track: { ...track, id: "another", title: "After the Rain", album: undefined } },
  "unknown-duration": { ...playing, track: { title: "Midnight Broadcast", artist: "Studio 4" } },
  idle: { state: "stopped", capturedAt: now, capabilities: {} },
  permission: unavailable("permission", now),
  "not-running": unavailable("notRunning", now),
};

const mock = new MockMediaProvider(Object.values(cases), new Map([[track.id, art.toBuffer("image/png")]]), () => now);
const signal = new AbortController().signal;
const gallery = createCanvas(840, (Object.keys(cases).length + 1) * 110 + 10);
const board = gallery.getContext("2d");
board.fillStyle = "#0c0e12";
board.fillRect(0, 0, gallery.width, gallery.height);
board.font = '600 14px "Avenir Next", sans-serif';
const settings = readSettings({});
const alignment = renderSeamTest(true);
const [testLeft, testRight] = splitPanels(alignment);
const outputs = new Map<string, Canvas>([
  ["alignment-dual", alignment], ["alignment-left", testLeft], ["alignment-right", testRight],
]);

for (const [index, name] of Object.keys(cases).entries()) {
  mock.select(index);
  const snapshot = await mock.read(signal);
  const data = snapshot.track?.id ? await mock.readArtwork(snapshot.track.id, signal) : undefined;
  const artwork = data ? await decodeArtwork(data) : undefined;
  const displaySettings = name === "artwork tint" ? { ...settings, adaptive: true } : settings;
  const paired = renderDisplay({ snapshot, artwork }, displaySettings, true, now);
  const single = renderDisplay({ snapshot, artwork }, displaySettings, false, now);
  const y = 10 + index * 110;
  board.drawImage(paired, 10, y);
  board.drawImage(single, 420, y);
  board.fillStyle = "#a6b5c4";
  board.fillText(name.replaceAll("-", " "), 643, y + 54);
  if (name === "playing") {
    const [left, right] = splitPanels(paired);
    const enlarged = createCanvas(1200, 300);
    enlarged.getContext("2d").drawImage(paired, 0, 0, enlarged.width, enlarged.height);
    for (const [key, canvas] of Object.entries({ single, dual: paired, left, right, enlarged })) outputs.set(key, canvas);
  }
}
board.drawImage(alignment, 10, gallery.height - 110);
board.fillText("alignment test", 643, gallery.height - 56);
outputs.set("gallery", gallery);
for (const [name, canvas] of outputs) {
  await writeFile(new URL(`${name}.png`, destination), canvas.toBuffer("image/png"));
}
console.log(`Wrote ${outputs.size} synthetic previews to previews/.`);
