import assert from "node:assert/strict";
import test from "node:test";
import { AppleMusicProvider, artworkFormat, classifyMusicError, parseArtworkDescriptor, parseMusicSnapshot } from "../src/providers/AppleMusicProvider.ts";
import { progressAt, sameTrack } from "../src/providers/MediaProvider.ts";
import { MockMediaProvider } from "../src/providers/MockMediaProvider.ts";

const signal = new AbortController().signal;

test("normalizes Music metadata and derives seek and artwork capabilities", () => {
  const value = parseMusicSnapshot(JSON.stringify({
    state: "playing", id: "persistent:12ab", title: " 東京 👩‍🎤 ", artist: "Émile\n& Sora",
    album: "Night\tSky", duration: 195.5, position: 0,
  }), 25);
  assert.deepEqual(value.track, {
    id: "persistent:12ab", title: "東京 👩‍🎤", artist: "Émile\n& Sora", album: "Night\tSky", duration: 195.5,
  });
  assert.equal(value.position, 0);
  assert.equal(value.capturedAt, 25);
  assert.equal(value.capabilities.seek, true);
  assert.equal(value.capabilities.artwork, true);
});

test("preserves unknown fields and rejects malformed Music output", () => {
  const stream = parseMusicSnapshot('{"state":"playing","title":"Live","id":"persistent:0000","duration":0,"position":-1}', 0);
  assert.equal(stream.track?.id, undefined);
  assert.equal(stream.track?.duration, undefined);
  assert.equal(stream.position, undefined);
  assert.equal(stream.capabilities.seek, false);
  assert.equal(stream.capabilities.artwork, false);
  assert.equal(parseMusicSnapshot('{"status":"notRunning"}', 0).issue, "notRunning");
  assert.equal(parseMusicSnapshot('{"status":"changed"}', 0).state, "unknown");
  assert.equal(parseMusicSnapshot('{"state":"stopped","title":"Old"}', 0).track, undefined);
  for (const invalid of ["", "[]", "null", "{}", '{"state":"unexpected"}']) assert.throws(() => parseMusicSnapshot(invalid, 0));
});

test("classifies subprocess failures without retaining subprocess text", () => {
  assert.equal(classifyMusicError({ stderr: "Not authorized (-1743)" }), "permission");
  assert.equal(classifyMusicError({ stderr: "Would require consent (-1744)" }), "permission");
  assert.equal(classifyMusicError({ stderr: "Connection invalid (-609)" }), "notRunning");
  assert.equal(classifyMusicError({ stderr: "AppleEvent timed out (-1712)" }), "timeout");
  assert.equal(classifyMusicError({ killed: true }), "timeout");
  assert.equal(classifyMusicError({ code: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" }), "unavailable");
});

test("reads supported AppleScript artwork descriptors without accepting unknown payloads", () => {
  assert.equal(artworkFormat(parseArtworkDescriptor("«data JPEGFFD8FFE8»\n")!), "JPEG");
  assert.equal(artworkFormat(parseArtworkDescriptor("«data tdta89504E470D0A1A0A»")!), "PNG");
  for (const value of ['"changed"', "missing value", "«data tdtaXYZ»", "«data tdtaFFD8F»", "«data tdtaAABB»"]) {
    assert.equal(parseArtworkDescriptor(value), undefined);
  }
});

test("passes seek data as distinct arguments and only opens Music on command", async () => {
  const calls: unknown[] = [];
  const provider = new AppleMusicProvider("/synthetic/script", async (operation, args) => {
    calls.push([operation, args]);
    return operation === "snapshot" ? '{"status":"notRunning"}' : "{}";
  }, async () => { calls.push("open"); });
  assert.equal((await provider.read(signal)).issue, "notRunning");
  assert.deepEqual(calls, [["snapshot", []]]);
  assert.equal(await provider.command({ kind: "seek", seconds: 1.5, track: {} }, signal), "unsupported");
  assert.equal(await provider.command({ kind: "seek", seconds: -5, track: { id: "database:5", title: 'Track "A"\n&%$' } }, signal), "ok");
  assert.deepEqual(calls.at(-1), ["seek", ["-5", "database:5", 'Track "A"\n&%$']]);
  assert.equal(await provider.command({ kind: "open" }, signal), "ok");
  assert.equal(calls.at(-1), "open");
});

test("interpolates only while playing and clamps confirmed positions", () => {
  const value = parseMusicSnapshot('{"state":"playing","title":"Test","duration":12,"position":10}', 2000);
  assert.equal(progressAt(value, 1000), 10);
  assert.equal(progressAt(value, 2500), 10.5);
  assert.equal(progressAt(value, 9000), 12);
  assert.equal(progressAt({ ...value, state: "paused" }, 9000), 10);
  assert.equal(progressAt({ ...value, position: undefined }, 9000), undefined);
  assert.equal(sameTrack({ id: "a", title: "A" }, { id: "a", title: "Updated" }), true);
  assert.equal(sameTrack({ id: "a", title: "A" }, { title: "A" }), false);
  assert.equal(sameTrack({ artist: "A", title: "Same" }, { artist: "B", title: "Same" }), false);
});

test("mock provider models pause, seek, track transitions and provider errors", async () => {
  const a = parseMusicSnapshot('{"state":"playing","title":"A","id":"persistent:a","duration":30,"position":5}', 0);
  const b = parseMusicSnapshot('{"state":"playing","title":"B","id":"persistent:b","duration":20,"position":0}', 0);
  const mock = new MockMediaProvider([a, b], undefined, () => 440);
  assert.equal((await mock.read(signal)).capturedAt, 440);
  assert.equal(await mock.command({ kind: "toggle" }, signal), "ok");
  assert.equal((await mock.read(signal)).state, "paused");
  assert.equal(await mock.command({ kind: "seek", seconds: 40, track: a.track! }, signal), "ok");
  assert.equal((await mock.read(signal)).position, 30);
  assert.equal(await mock.command({ kind: "next" }, signal), "ok");
  assert.equal((await mock.read(signal)).track?.title, "B");
  assert.equal(await mock.command({ kind: "seek", seconds: -5, track: a.track! }, signal), "changed");
  mock.setError(new Error("mock failure"));
  await assert.rejects(() => mock.read(signal), /mock failure/);
});
