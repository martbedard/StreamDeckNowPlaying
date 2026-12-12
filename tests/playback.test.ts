import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate, setTimeout as delay } from "node:timers/promises";
import { createCanvas } from "@napi-rs/canvas";
import { parseMusicSnapshot } from "../src/providers/AppleMusicProvider.ts";
import { unavailable, type MediaProvider, type PlaybackCommand, type PlaybackSnapshot } from "../src/providers/MediaProvider.ts";
import { DisplayCoordinator } from "../src/rendering/DisplayCoordinator.ts";
import { PlaybackStateService, type PlaybackTiming, type PlaybackView } from "../src/services/PlaybackStateService.ts";

function sample(id: string, state = "paused"): PlaybackSnapshot {
  return parseMusicSnapshot(JSON.stringify({ id: `persistent:${id}`, title: id, state, position: 10, duration: 30 }), 0);
}

function timing() {
  let now = 0;
  const timers = new Map<ReturnType<typeof setTimeout>, { run: () => void; at: number }>();
  let index = 0;
  const clock: PlaybackTiming = {
    now: () => now,
    schedule: (run, delay) => {
      const timer = ++index as unknown as ReturnType<typeof setTimeout>;
      timers.set(timer, { run, at: now + delay });
      return timer;
    },
    cancel: timer => { timers.delete(timer); },
  };
  return {
    clock, timers,
    next: () => {
      const entry = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      assert.ok(entry);
      timers.delete(entry[0]);
      now = entry[1].at;
      entry[1].run();
    },
  };
}

test("shares artwork across polls, clears it on track change, and stops scheduled reads when hidden", async () => {
  const scheduler = timing();
  const art = createCanvas(4, 4).toBuffer("image/png");
  let current = sample("a");
  const requests: string[] = [];
  const views: PlaybackView[] = [];
  const provider: MediaProvider = {
    id: "test",
    read: async () => current,
    readArtwork: async id => { requests.push(id); return id.endsWith("a") ? art : undefined; },
    command: async () => "ok",
  };
  const service = new PlaybackStateService(provider, view => views.push(view), scheduler.clock);
  service.setVisible(true);
  await setImmediate();
  assert.ok(service.view.artwork);
  scheduler.next();
  await setImmediate();
  assert.deepEqual(requests, ["persistent:a"]);
  current = sample("b");
  scheduler.next();
  await setImmediate();
  assert.equal(views.find(view => view.snapshot.track?.title === "b")?.artwork, undefined);
  assert.equal(service.view.artwork, undefined);
  current = sample("a");
  scheduler.next();
  await setImmediate();
  assert.ok(service.view.artwork);
  assert.deepEqual(requests, ["persistent:a", "persistent:b"]);
  service.setVisible(false);
  assert.equal(scheduler.timers.size, 0);
  assert.equal(service.view.artwork, undefined);
});

test("retries missing and failed artwork reads without changing tracks", async () => {
  const { clock, next } = timing();
  const art = createCanvas(4, 4).toBuffer("image/png");
  const current = sample("a");
  const attempts: number[] = [];
  const provider: MediaProvider = {
    id: "test",
    read: async () => current,
    readArtwork: async () => {
      attempts.push(clock.now());
      if (attempts.length === 1) return;
      if (attempts.length === 2) throw new Error("Transient artwork failure");
      return art;
    },
    command: async () => "ok",
  };
  const service = new PlaybackStateService(provider, () => {}, clock);
  service.setVisible(true);
  await setImmediate();
  assert.equal(service.view.artwork, undefined);
  while (clock.now() < 17_500) {
    next();
    await setImmediate();
  }
  assert.deepEqual(attempts, [0, 10_000]);
  assert.equal(service.view.artwork, undefined);
  next();
  await waitFor(() => service.view.artwork !== undefined);
  next();
  await setImmediate();
  assert.deepEqual(attempts, [0, 10_000, 20_000]);
  service.setVisible(false);
});

test("aborts hidden work and ignores an artwork completion from a prior visible session", async () => {
  const scheduler = timing();
  const first = Promise.withResolvers<Buffer>();
  let signal: AbortSignal | undefined;
  let current = sample("a");
  let reads = 0;
  const provider: MediaProvider = {
    id: "test",
    read: async () => { reads++; return current; },
    readArtwork: async (id, abort) => {
      if (id.endsWith("a")) { signal = abort; return first.promise; }
    },
    command: async () => "ok",
  };
  const service = new PlaybackStateService(provider, () => {}, scheduler.clock);
  service.setVisible(true);
  await setImmediate();
  assert.ok(signal);
  service.setVisible(false);
  current = sample("b");
  service.setVisible(true);
  assert.equal(signal.aborted, true);
  assert.equal(reads, 1);
  first.resolve(createCanvas(5, 5).toBuffer("image/png"));
  await setImmediate();
  assert.equal(reads, 2);
  assert.equal(service.view.snapshot.track?.title, "b");
  assert.equal(service.view.artwork, undefined);
  service.setVisible(false);
});

test("serializes commands and samples the new track before applying a pending seek", async () => {
  const scheduler = timing();
  const hold = Promise.withResolvers<void>();
  const calls: string[] = [];
  let current = sample("a");
  const provider: MediaProvider = {
    id: "test",
    read: async () => { calls.push("read"); return { ...current, capabilities: { ...current.capabilities, artwork: false } }; },
    readArtwork: async () => undefined,
    command: async command => {
      calls.push(command.kind);
      if (command.kind === "next") {
        await hold.promise;
        current = sample("b");
      }
      return "ok";
    },
  };
  const service = new PlaybackStateService(provider, () => {}, scheduler.clock);
  service.setVisible(true);
  await setImmediate();
  const original = current.track!;
  const skip = service.execute({ kind: "next" });
  const seek = service.execute({ kind: "seek", track: original, seconds: 5 });
  const hidden = service.execute({ kind: "toggle" }, () => false);
  assert.deepEqual(calls, ["read", "next"]);
  hold.resolve();
  assert.equal(await skip, "ok");
  assert.equal(await seek, "changed");
  assert.equal(await hidden, "changed");
  assert.equal(calls.includes("seek") || calls.includes("toggle"), false);
  service.setVisible(false);
});

test("backs off while unavailable and slows down when automation needs consent", async () => {
  const { clock, timers, next } = timing();
  let issue: "unavailable" | "permission" = "unavailable";
  const provider: MediaProvider = {
    id: "test", read: async () => unavailable(issue, clock.now()),
    readArtwork: async () => undefined, command: async () => "ok",
  };
  const service = new PlaybackStateService(provider, () => {}, clock);
  const untilRead = () => [...timers.values()][0]!.at - clock.now();
  service.setVisible(true);
  await setImmediate();
  assert.equal(untilRead(), 3000);
  next();
  await setImmediate();
  assert.equal(untilRead(), 6000);
  issue = "permission";
  next();
  await setImmediate();
  assert.equal(untilRead(), 30000);
  service.setVisible(false);
});

async function waitFor(condition: () => boolean) {
  const end = performance.now() + 2000;
  while (!condition() && performance.now() < end) await delay(10);
  assert.ok(condition(), "Expected event did not arrive");
}

test("throttles bursts, accumulates seek ticks, and cancels pending seek on page change", async () => {
  const current = sample("a");
  const commands: PlaybackCommand[] = [];
  const errors: string[] = [];
  let reads = 0;
  const display = new DisplayCoordinator({
    id: "test",
    read: async () => { reads++; return { ...current, capabilities: { ...current.capabilities, artwork: false } }; },
    readArtwork: async () => undefined,
    command: async command => { commands.push(command); return "ok"; },
  }, message => errors.push(message));
  const appear = (id: string, role: "primary" | "companion", column: number) => display.appear({
    id, role, column, row: 0, device: "a", settings: {}, send: async () => {}, alert: async () => {},
  });
  appear("left", "primary", 2);
  appear("right", "companion", 3);
  try {
    await waitFor(() => reads > 0);
    display.dial("left", "rotate", 4);
    display.dial("left", "rotate", 3);
    display.dial("left", "rotate", -3);
    display.dial("right", "rotate", 3);
    display.dial("right", "rotate", -1);
    await waitFor(() => commands.length === 2);
    assert.equal(commands[0]?.kind, "next");
    assert.deepEqual(commands[1], { kind: "seek", seconds: 10, track: current.track });
    display.dial("right", "rotate", 1);
    display.disappear("right");
    await delay(145);
    assert.equal(commands.length, 2);
    assert.deepEqual(errors, []);
  } finally {
    display.disappear("left");
    display.disappear("right");
  }
});

test("short taps on either dial open Music and dial presses still toggle playback", async () => {
  const current = sample("a", "playing");
  const commands: string[] = [];
  let reads = 0;
  const display = new DisplayCoordinator({
    id: "test",
    read: async () => { reads++; return { ...current, capabilities: { ...current.capabilities, artwork: false } }; },
    readArtwork: async () => undefined,
    command: async command => { commands.push(command.kind); return "ok"; },
  }, () => {});
  for (const [id, role, column] of [["left", "primary", 2], ["right", "companion", 3]] as const) {
    display.appear({ id, role, column, row: 0, device: "a", settings: {}, send: async () => {}, alert: async () => {} });
  }
  try {
    await waitFor(() => reads > 0);
    display.dial("left", "touch");
    display.dial("right", "touch", 0, true);
    display.dial("right", "touch");
    display.dial("left", "down");
    display.dial("right", "down");
    await waitFor(() => commands.length >= 4);
    assert.deepEqual(commands, ["open", "open", "toggle", "toggle"]);
  } finally {
    display.disappear("left");
    display.disappear("right");
  }
});

test("the paired pause symbol blinks on the right panel and stops after the actions disappear", async () => {
  const current = sample("a");
  const left: string[] = [];
  const right: string[] = [];
  let reads = 0;
  const display = new DisplayCoordinator({
    id: "test",
    read: async () => { reads++; return { ...current, capabilities: { ...current.capabilities, artwork: false } }; },
    readArtwork: async () => undefined,
    command: async () => "ok",
  }, () => {});
  for (const [id, role, column, messages] of [["left", "primary", 2, left], ["right", "companion", 3, right]] as const) {
    display.appear({ id, role, column, row: 0, device: "a", settings: {}, send: async image => { messages.push(image); }, alert: async () => {} });
  }
  try {
    await waitFor(() => left.length > 0 && right.length > 0 && reads > 0);
    const initialLeft = left.length;
    const initialRight = right.length;
    const litFrame = right.at(-1);
    await waitFor(() => right.length > initialRight);
    assert.notEqual(right.at(-1), litFrame);
    await waitFor(() => right.length > initialRight + 1);
    assert.equal(right.at(-1), litFrame);
    assert.equal(left.length, initialLeft);
  } finally {
    display.disappear("left");
    display.disappear("right");
  }
  const hidden = right.length;
  await delay(1150);
  assert.equal(right.length, hidden);
});
