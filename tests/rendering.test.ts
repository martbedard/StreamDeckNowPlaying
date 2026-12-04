import assert from "node:assert/strict";
import test from "node:test";
import { createCanvas } from "@napi-rs/canvas";
import { groupPanels, type Panel } from "../src/rendering/DisplayCoordinator.ts";
import { fitText, renderDisplay, renderSeamTest, splitPanels } from "../src/rendering/NowPlayingRenderer.ts";
import { readSettings } from "../src/services/SettingsService.ts";
import { ArtworkCache, decodeArtwork } from "../src/services/ArtworkService.ts";
import { parseMusicSnapshot } from "../src/providers/AppleMusicProvider.ts";

test("validates defaults and values supplied by the inspector", () => {
  assert.deepEqual(readSettings(null), {
    pairing: true, group: "", showAlbum: true, showProgress: true, showTimes: true, adaptive: false, seamTest: false, seekStep: 5,
  });
  const settings = readSettings({ group: "  Dials_3-4  ", seekStep: 15, showAlbum: false, adaptive: true });
  assert.equal(settings.group, "dials_3-4");
  assert.equal(settings.seekStep, 15);
  assert.equal(settings.showAlbum, false);
  assert.equal(settings.adaptive, true);
  assert.equal(readSettings({ group: "🪐", seekStep: "10", seamTest: "true" }).group, "");
  assert.equal(readSettings({ seekStep: "10" }).seekStep, 5);
});

function panel(id: string, role: Panel["role"], device: string, column: number, settings = readSettings({})): Panel {
  return { id, role, device, column, settings, row: 0 };
}

test("pairs unique adjacent contexts within the same device and matching group", () => {
  const a = panel("a", "primary", "deviceA", 2);
  const b = panel("b", "companion", "deviceA", 3);
  const c = panel("c", "companion", "deviceB", 3);
  const d = panel("d", "companion", "deviceA", 1);
  assert.deepEqual(groupPanels([b, a, c, d]), [[a, b], [c], [d]]);
  assert.deepEqual(groupPanels([a, c]), [[a], [c]]);
  assert.deepEqual(groupPanels([a, { ...b, row: 1 }]), [[a], [{ ...b, row: 1 }]]);
  assert.equal(groupPanels([a, b, { ...b, id: "new-page" }]).every(group => group.length === 1), true);
  assert.equal(groupPanels([a, { ...b, settings: readSettings({ group: "different" }) }]).length, 2);
  assert.equal(groupPanels([a, { ...b, settings: readSettings({ pairing: false }) }]).length, 2);
});

test("dial slices reproduce the original composite pixel for pixel", () => {
  const composite = renderSeamTest(true, 1, "Right · Dial +1");
  const halves = splitPanels(composite);
  assert.equal(composite.width, 400);
  assert.equal(composite.height, 100);
  const stitched = createCanvas(400, 100);
  for (const [i, half] of halves.entries()) {
    assert.deepEqual([half.width, half.height], [200, 100]);
    stitched.getContext("2d").drawImage(half, 200 * i, 0);
  }
  assert.deepEqual(stitched.getContext("2d").getImageData(0, 0, 400, 100).data, composite.getContext("2d").getImageData(0, 0, 400, 100).data);
  assert.throws(() => splitPanels(renderSeamTest(false)), RangeError);
});

test("ellipsizes at a measured Unicode grapheme boundary", () => {
  const ctx = createCanvas(200, 100).getContext("2d");
  ctx.font = '600 15px "Avenir Next", sans-serif';
  const visible = "É 👩‍🎤";
  const available = ctx.measureText(visible + "…").width;
  assert.equal(fitText(ctx, visible + " 東京 Über", available), visible + "…");
  assert.equal(fitText(ctx, "short", 0), "");
});

test("uses display settings and omits the progress meter for an unknown duration", () => {
  const snapshot = parseMusicSnapshot('{"state":"paused","title":"Test","album":"Synthetic","position":55}', 0);
  const defaultSettings = readSettings({});
  const first = renderDisplay({ snapshot }, defaultSettings, false, 0);
  const second = renderDisplay({ snapshot }, readSettings({ showProgress: false }), false, 0);
  const withoutTime = renderDisplay({ snapshot }, readSettings({ showTimes: false }), false, 0);
  assert.equal(first.toDataURL("image/png"), second.toDataURL("image/png"));
  assert.notEqual(first.toDataURL("image/png"), withoutTime.toDataURL("image/png"));
});

test("bounds and expires artwork cache entries and handles undecodable bytes", async () => {
  const art = createCanvas(6, 6);
  const decoded = await decodeArtwork(art.toBuffer("image/png"));
  assert.deepEqual([decoded?.width, decoded?.height], [160, 160]);
  assert.equal(await decodeArtwork(Buffer.from("not an image")), undefined);
  const cache = new ArtworkCache();
  for (let i = 0; i < 12; i++) cache.remember(String(i), art, 1000);
  assert.equal(cache.lookup("0", 0)?.image, art);
  cache.remember("12", undefined, 5);
  assert.equal(cache.lookup("1", 0), undefined);
  assert.equal(cache.lookup("0", 0)?.image, art);
  assert.deepEqual(cache.lookup("12", 4), { image: undefined, expires: 5 });
  assert.equal(cache.lookup("12", 5), undefined);
});

test("artwork tint remains visible across both dial regions and falls back without a cover", () => {
  const artwork = createCanvas(20, 20);
  const ctx = artwork.getContext("2d");
  ctx.fillStyle = "#f25018";
  ctx.fillRect(0, 0, 20, 20);
  const snapshot = parseMusicSnapshot('{"state":"playing","title":"Test"}', 0);
  const normal = readSettings({});
  const tinted = readSettings({ adaptive: true });
  const view = { snapshot, artwork };
  const defaultDisplay = renderDisplay(view, normal, true, 0);
  const tintedDisplay = renderDisplay(view, tinted, true, 0);
  for (const x of [110, 360]) {
    const [red, , blue] = tintedDisplay.getContext("2d").getImageData(x, 5, 1, 1).data;
    const [defaultRed] = defaultDisplay.getContext("2d").getImageData(x, 5, 1, 1).data;
    assert.ok(red! > defaultRed! + 15 && red! > blue! + 15);
  }
  assert.deepEqual(
    renderDisplay({ snapshot }, tinted, true, 0).toBuffer("image/png"),
    renderDisplay({ snapshot }, normal, true, 0).toBuffer("image/png"),
  );
});
