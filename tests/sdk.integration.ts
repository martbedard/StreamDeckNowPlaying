import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { createCanvas } from "@napi-rs/canvas";
import { WebSocketServer, type WebSocket } from "ws";
import { AppleMusicProvider } from "../src/providers/AppleMusicProvider.ts";
import { renderSeamTest, splitPanels } from "../src/rendering/NowPlayingRenderer.ts";

const exec = promisify(execFile);
const uuid = "com.martbedard.streamdecknowplaying";
const imagePair = (phase: number, label: string) => splitPanels(renderSeamTest(true, phase, label)).map(canvas => canvas.toDataURL("image/png"));
const tolerance = 5000;

interface Message {
  event: string;
  uuid?: string;
  context?: string;
  payload?: { panel?: string };
}

test("the packaged plugin registers, routes encoder events, pairs PNG feedback, and recovers from page and device changes", {
  timeout: 30_000,
}, async t => {
  const workspace = await mkdtemp(join(tmpdir(), "StreamDeckNowPlayingTest-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  await exec("/usr/bin/unzip", ["-q", `dist/${uuid}.streamDeckPlugin`, "-d", workspace]);
  const cwd = join(workspace, `${uuid}.sdPlugin`);
  const manifest = JSON.parse(await readFile(join(cwd, "manifest.json"), "utf8"));
  assert.equal(manifest.Nodejs.Version, "24");
  assert.match(process.version, /^v24\./, "Run the package integration test under Node 24.");
  assert.equal(manifest.UUID, uuid);
  assert.deepEqual(manifest.OS.map((os: { Platform: string }) => os.Platform), ["mac"]);

  const artwork = createCanvas(20, 20);
  const art = artwork.getContext("2d");
  art.fillStyle = "#eb43a0";
  art.fillRect(0, 0, 20, 20);
  const hex = artwork.toBuffer("image/png").toString("hex");
  const fixture = { state: "playing", id: "persistent:abc", title: "Synthetic Track", artist: "Fixture", duration: 240, position: 27 };
  await writeFile(join(cwd, "scripts", "Music.applescript"), `on run argv
  if item 1 of argv is "artwork" then return «data tdta${hex}»
  if item 1 of argv is "snapshot" then return ${JSON.stringify(JSON.stringify(fixture))}
  return "{}"
end run
`);

  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  const messages: Message[] = [];
  let socket: WebSocket;
  server.on("connection", connection => {
    socket = connection;
    connection.on("message", data => { messages.push(JSON.parse(data.toString())); });
  });
  await once(server, "listening");
  const address = server.address();
  assert.ok(typeof address === "object" && address);
  const registration = randomUUID();
  const deviceInfo = { id: "device-1", type: 7, name: "Simulated Stream Deck +", size: { rows: 2, columns: 4 } };
  const info = {
    application: { version: "7.6.1", platform: "mac", platformVersion: "27.2", language: "en", font: "Avenir Next" },
    plugin: { uuid, version: manifest.Version }, devices: [deviceInfo], colors: {}, devicePixelRatio: 2,
  };
  const child = spawn(process.execPath, [
    manifest.CodePath, "-port", String(address.port), "-pluginUUID", registration,
    "-registerEvent", "registerPlugin", "-info", JSON.stringify(info),
  ], { cwd, stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  const closed = once(child, "exit");
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await closed;
    for (const client of server.clients) client.terminate();
    server.close();
  });

  async function waitFor(predicate: () => boolean, description: string): Promise<void> {
    const until = performance.now() + tolerance;
    while (!predicate() && performance.now() < until && child.exitCode === null) await delay(10);
    assert.ok(predicate(), `${description}. Received events: ${messages.map(message => message.event).join(", ")} ${stderr}`);
  }

  const role = (context: string) => context.startsWith("right") ? "companion" : "primary";
  function send(event: string, context: string, extra: Record<string, unknown> = {}): void {
    socket.send(JSON.stringify({
      event, action: `${uuid}.${role(context)}`, context, device: deviceInfo.id,
      payload: { controller: "Encoder", coordinates: { row: 0, column: role(context) === "primary" ? 2 : 3 }, settings: {}, ...extra },
    }));
  }
  function feedback(context: string, expected: string, after = 0): boolean {
    return messages.slice(after).some(message => message.event === "setFeedback" && message.context === context && message.payload?.panel === expected);
  }
  await waitFor(() => messages.some(message => message.event === "registerPlugin" && message.uuid === registration), "Plugin registration");
  send("willAppear", "left", { settings: { seamTest: true } });
  send("willAppear", "right");
  let expected = imagePair(0, "");
  await waitFor(() => feedback("left", expected[0]!) && feedback("right", expected[1]!), "Matched pair");
  for (const [event, context, extra, label] of [
    ["dialRotate", "right", { ticks: 2, pressed: false }, "Right · Dial +2"],
    ["dialDown", "left", {}, "Left · Press"],
    ["dialUp", "left", {}, "Left · Release"],
    ["touchTap", "right", { tapPos: [50, 50], hold: false }, "Right · Tap"],
  ] as const) {
    const after = messages.length;
    send(event, context, extra);
    expected = imagePair(["dialRotate", "dialDown", "dialUp", "touchTap"].indexOf(event) + 1, label);
    // A panel whose pixels stay identical is deliberately skipped.
    await waitFor(() => expected.every((data, i) => feedback(i === 0 ? "left" : "right", data, after)
      || messages.slice(0, after).findLast(message => message.event === "setFeedback" && message.context === (i === 0 ? "left" : "right"))?.payload?.panel === data), label);
  }

  send("willDisappear", "right");
  const single = renderSeamTest(false, 4, "Right · Tap").toDataURL("image/png");
  await waitFor(() => feedback("left", single), "Standalone after companion disappears");
  send("willAppear", "right-after-page");
  await waitFor(() => feedback("right-after-page", expected[1]!), "Pair restored on new context");

  const beforeReconnect = messages.length;
  socket!.send(JSON.stringify({ event: "deviceDidDisconnect", device: deviceInfo.id }));
  await delay(80);
  socket!.send(JSON.stringify({ event: "deviceDidConnect", device: deviceInfo.id, deviceInfo }));
  await waitFor(() => feedback("left", expected[0]!, beforeReconnect) && feedback("right-after-page", expected[1]!, beforeReconnect), "Feedback restored on reconnect");

  const liveStart = messages.length;
  send("didReceiveSettings", "left", { settings: { seamTest: false } });
  await waitFor(() => messages.slice(liveStart).filter(message => message.context === "left" && message.event === "setFeedback").length >= 2, "Packaged AppleScript runner and artwork");
  assert.ok(messages.slice(liveStart).some(message => message.context === "right-after-page" && message.event === "setFeedback"));

  const afterSettings = messages.length;
  send("didReceiveSettings", "left", { settings: { seamTest: true } });
  const [leftAlignment, rightAlignment] = imagePair(0, "");
  await waitFor(() => feedback("left", leftAlignment!, afterSettings)
    && feedback("right-after-page", rightAlignment!, afterSettings), "Turning on alignment in settings redraws both dials");

  send("willDisappear", "left");
  send("willDisappear", "right-after-page");
  socket!.close();
  const status = await Promise.race([closed, delay(3000, ["timeout"], { ref: false })]);
  assert.equal(status[0], 0, "Packaged process should exit when the host disconnects.");
});

test("a running AppleScript subprocess can be cancelled without waiting for the script", { timeout: 10_000 }, async t => {
  const workspace = await mkdtemp(join(tmpdir(), "StreamDeckNowPlayingCancel-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const fixture = join(workspace, "wait.applescript");
  await writeFile(fixture, 'on run argv\n  delay 9\n  return "{}"\nend run\n');
  const controller = new AbortController();
  const provider = new AppleMusicProvider(fixture);
  const started = performance.now();
  const reading = provider.read(controller.signal);
  const pending = Symbol("pending");
  assert.equal(await Promise.race([reading, delay(150, pending)]), pending);
  controller.abort();
  const snapshot = await reading;
  assert.equal(snapshot.state, "unavailable");
  assert.ok(performance.now() - started < 3000, "Cancelling should return before the configured process timeout.");
});
