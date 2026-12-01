import { fileURLToPath } from "node:url";
import { AppleMusicProvider, artworkFormat, classifyMusicError } from "../src/providers/AppleMusicProvider.ts";

const provider = new AppleMusicProvider(fileURLToPath(new URL("../com.martbedard.streamdecknowplaying.sdPlugin/scripts/Music.applescript", import.meta.url)));
const started = performance.now();
const signal = AbortSignal.timeout(10_000);
const snapshot = await provider.read(signal);
const snapshotMs = Math.round(performance.now() - started);
const artworkStarted = performance.now();
let artwork: { available: boolean; format?: string; bytes?: number; reason?: string };
try {
  const bytes = snapshot.track?.id ? await provider.readArtwork(snapshot.track.id, signal) : undefined;
  artwork = bytes ? { available: true, format: artworkFormat(bytes), bytes: bytes.length }
    : { available: false, reason: snapshot.track?.id ? "Missing, changed, or unsupported format" : "No track ID" };
} catch (error) {
  artwork = { available: false, reason: classifyMusicError(error) };
}

console.log(JSON.stringify({
  provider: provider.id,
  state: snapshot.state,
  issue: snapshot.issue,
  timingsMs: { snapshot: snapshotMs, artwork: Math.round(performance.now() - artworkStarted) },
  fields: {
    id: !!snapshot.track?.id, title: !!snapshot.track?.title, artist: !!snapshot.track?.artist,
    album: !!snapshot.track?.album, duration: snapshot.track?.duration !== undefined, position: snapshot.position !== undefined,
  },
  capabilities: snapshot.capabilities,
  artwork,
  transportVerified: false,
}, null, 2));
