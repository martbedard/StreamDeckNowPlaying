import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";

const source = await readFile(new URL("../com.martbedard.streamdecknowplaying.sdPlugin/ui/inspector.js", import.meta.url), "utf8");
const inspectorId = "inspector-session";
const dialContext = "assigned-dial";
const prefix = "com.martbedard.streamdecknowplaying";
const field = (name: string, type: string, value: string, checked = false) => ({
  name, type, value, checked, validity: { valid: true },
});

function openInspector(role: "primary" | "companion", settings: Record<string, unknown>) {
  const action = `${prefix}.${role}`;
  const checkbox = field(role === "primary" ? "seamTest" : "adaptive", "checkbox", "on");
  const seek = { ...field("seekStep", "select-one", "5"), options: [{ value: "5" }, { value: "15" }] };
  const fields = role === "primary" ? [checkbox] : [seek, checkbox];
  const changes = new EventEmitter();
  const form = {
    disabled: true,
    querySelectorAll: () => fields,
    addEventListener: changes.on.bind(changes),
  };
  class Socket extends EventEmitter {
    static OPEN = 1;
    readyState = Socket.OPEN;
    addEventListener = this.on;
    send(message: string) { sent.push(JSON.parse(message)); }
  }
  const sent: unknown[] = [];
  const socket = new Socket();
  const pane = { remove() {}, hidden: true };
  const window = runInNewContext(source + "\nwindow", {
    window: {},
    document: { querySelector: (selector: string) => selector === "fieldset" ? form : pane },
    WebSocket: new Proxy(Socket, { construct: () => socket }),
  });
  window.connectElgatoStreamDeckSocket("1234", inspectorId, "registerPropertyInspector", "{}", JSON.stringify({
    action, context: dialContext, payload: { settings },
  }));
  socket.emit("open");
  assert.equal(form.disabled, false);
  assert.deepEqual(sent.shift(), { event: "registerPropertyInspector", uuid: inspectorId });
  return { action, checkbox, seek, socket, changes, sent };
}

test("the primary inspector sends live settings to its registered socket context", () => {
  const { action, checkbox, socket, changes, sent } = openInspector("primary", { showAlbum: false });
  checkbox.checked = true;
  changes.emit("change", { target: checkbox });
  assert.deepEqual(sent, [{ action, context: inspectorId, event: "setSettings", payload: { showAlbum: false, seamTest: true } }]);

  socket.emit("message", { data: JSON.stringify({
    event: "didReceiveSettings", context: dialContext, payload: { settings: { seamTest: false } },
  }) });
  assert.equal(checkbox.checked, false);
});

test("the companion sends a numeric seek increment and restores the saved value on opening", () => {
  const { action, seek, changes, sent } = openInspector("companion", { adaptive: true });
  assert.equal(seek.value, "5");
  seek.value = "15";
  changes.emit("change", { target: seek });
  const saved = { seekStep: 15, adaptive: true };
  assert.deepEqual(sent, [{ action, context: inspectorId, event: "setSettings", payload: saved }]);
  assert.equal(openInspector("companion", saved).seek.value, "15");
});
