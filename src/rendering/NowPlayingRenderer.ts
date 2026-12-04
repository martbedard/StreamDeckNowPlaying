import { createCanvas, setTextRenderer, type Canvas, type SKRSContext2D } from "@napi-rs/canvas";
import { progressAt, type PlaybackSnapshot } from "../providers/MediaProvider.ts";
import type { PlaybackView } from "../services/PlaybackStateService.ts";
import type { Settings } from "../services/SettingsService.ts";

setTextRenderer("system");

export const panelWidth = 200;
export const panelHeight = 100;
const fontFamily = '"Avenir Next", "Helvetica Neue", sans-serif';
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const tones = new WeakMap<Canvas, readonly [string, string]>();

export function fitText(context: SKRSContext2D, value: string, limit: number): string {
  const clean = value.replace(/\s+/gu, " ").trim();
  if (context.measureText(clean).width <= limit) return clean;
  if (context.measureText("…").width > limit) return "";
  let visible = "";
  for (const { segment } of graphemes.segment(clean)) {
    const next = visible + segment;
    if (context.measureText(next.trimEnd() + "…").width > limit) break;
    visible = next;
  }
  return visible.trimEnd() + "…";
}

function drawText(ctx: SKRSContext2D, value: string, x: number, y: number, width: number, options: { size: number; weight?: number; color: string }): void {
  ctx.font = `${options.weight ?? 500} ${options.size}px ${fontFamily}`;
  ctx.fillStyle = options.color;
  ctx.fillText(fitText(ctx, value, width), x, y);
}

function rounded(ctx: SKRSContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

function artworkTile(ctx: SKRSContext2D, image: Canvas | undefined, x: number, y: number, size: number): void {
  ctx.save();
  rounded(ctx, x, y, size, size, 9);
  ctx.clip();
  if (image) {
    ctx.drawImage(image, x, y, size, size);
  } else {
    const gradient = ctx.createLinearGradient(x, y, x + size, y + size);
    gradient.addColorStop(0, "#28404a");
    gradient.addColorStop(1, "#171e2c");
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, size, size);
    ctx.translate(x + size / 2, y + size / 2);
    ctx.strokeStyle = "#9db1c6";
    ctx.lineWidth = Math.max(1.3, size / 46);
    for (const ratio of [0.30, 0.21, 0.12]) {
      ctx.beginPath();
      ctx.arc(0, 0, size * ratio, -0.85, Math.PI * 1.65);
      ctx.stroke();
    }
    ctx.fillStyle = "#9bddd2";
    ctx.beginPath();
    ctx.arc(0, 0, size / 25, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}

function artworkTones(image: Canvas): readonly [string, string] {
  const cached = tones.get(image);
  if (cached) return cached;
  const sample = createCanvas(4, 4);
  const ctx = sample.getContext("2d");
  ctx.drawImage(image, 0, 0, 4, 4);
  const rgba = ctx.getImageData(0, 0, 4, 4).data;
  const channels = [0, 1, 2].map(channel => {
    let sum = 0;
    for (let i = channel; i < rgba.length; i += 4) sum += (rgba[i] ?? 0) * ((rgba[i - channel + 3] ?? 0) / 255);
    return sum / 16;
  });
  const tint = (base: number, strength: number) => `rgb(${channels.map(channel => Math.round(base + strength * channel)).join(",")})`;
  const colors = [tint(17, 0.26), tint(12, 0.14)] as const;
  tones.set(image, colors);
  return colors;
}

function status(snapshot: PlaybackSnapshot): { title: string; short: [string, string?]; hint: string } {
  if (snapshot.issue === "notRunning") return { title: "Apple Music Not Running", short: ["Apple Music", "Not Running"], hint: "Tap either dial to open Music" };
  if (snapshot.issue === "permission") return { title: "Permission Required", short: ["Permission", "Required"], hint: "Allow Music in Automation" };
  if (snapshot.issue === "timeout" || snapshot.issue === "unavailable") return { title: "Player Unavailable", short: ["Player", "Unavailable"], hint: "Checking Apple Music again" };
  if (snapshot.state === "playing" || snapshot.state === "paused") return { title: "Track Details Unavailable", short: ["Track Details", "Unavailable"], hint: "Apple Music" };
  if (snapshot.state === "unknown") return { title: "Checking Apple Music", short: ["Checking", "Apple Music"], hint: "" };
  return { title: "Nothing Playing", short: ["Nothing Playing"], hint: "Play a track in Apple Music" };
}

function clock(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function renderDisplay(view: PlaybackView, settings: Settings, paired: boolean, now: number, pauseVisible = true): Canvas {
  const width = paired ? panelWidth * 2 : panelWidth;
  const canvas = createCanvas(width, panelHeight);
  const ctx = canvas.getContext("2d");
  const background = ctx.createLinearGradient(0, 0, width, panelHeight);
  const [start, finish] = view.artwork && settings.adaptive ? artworkTones(view.artwork) : ["#202934", "#10151d"];
  background.addColorStop(0, start);
  background.addColorStop(1, finish);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, panelHeight);

  const { snapshot } = view;
  const { track } = snapshot;
  const x = paired ? 105 : 77;
  const end = width - (paired ? 15 : 9);
  const span = end - x;
  artworkTile(ctx, view.artwork, paired ? 10 : 8, paired ? 10 : 18, paired ? 80 : 61);

  if (!track) {
    const message = status(snapshot);
    if (paired) {
      drawText(ctx, message.title, x, 49, span, { size: 22, weight: 700, color: "#f1f5f8" });
      drawText(ctx, message.hint, x, 70, span, { size: 14, color: "#a8b6c7" });
    } else {
      const [line, second] = message.short;
      const label = { size: 14, weight: 700, color: "#f1f5f8" };
      drawText(ctx, line, x, second ? 38 : 52, span, label);
      if (second) drawText(ctx, second, x, 55, span, label);
      if (snapshot.issue === "permission") drawText(ctx, "Allow Automation", x, 70, span, { size: 10, color: "#a8b6c7" });
    }
    return canvas;
  }

  const paused = snapshot.state === "paused";
  const pauseWidth = paused ? (paired ? 32 : 23) : 0;
  drawText(ctx, track.title ?? "Unknown Track", x, 30, span - pauseWidth, { size: paired ? 23 : 15, weight: 700, color: "#f4f7fa" });
  if (paused && pauseVisible) {
    ctx.fillStyle = "#ebc880";
    const barWidth = paired ? 7 : 5;
    const gap = paired ? 6 : 5;
    const top = paired ? 11 : 14;
    const height = paired ? 24 : 18;
    ctx.fillRect(end - 2 * barWidth - gap, top, barWidth, height);
    ctx.fillRect(end - barWidth, top, barWidth, height);
  }
  const album = settings.showAlbum ? track.album : undefined;
  if (track.artist) drawText(ctx, track.artist, x, 50, span, { size: paired ? 15 : 12, weight: 600, color: "#cae4e2" });
  if (album) drawText(ctx, album, x, track.artist ? 65 : 51, span, { size: paired ? 12 : 10, color: "#aebccd" });

  const position = progressAt(snapshot, now);
  const duration = track.duration;
  const hasMeter = settings.showProgress && duration !== undefined && duration > 0 && position !== undefined;
  if (hasMeter) {
    const meterY = settings.showTimes ? 74 : 80;
    ctx.fillStyle = "#3b4959";
    rounded(ctx, x, meterY, span, 3, 1.5);
    ctx.fill();
    const filled = Math.round(span * position / duration);
    if (filled > 0) {
      ctx.fillStyle = "#87e3ce";
      rounded(ctx, x, meterY, filled, 3, 1.5);
      ctx.fill();
    }
  }
  if (settings.showTimes) {
    const timeY = hasMeter ? 91 : 86;
    const timeOptions = { size: paired ? 11 : 9, weight: 600, color: "#bfcbd8" };
    if (position !== undefined) drawText(ctx, clock(position), x, timeY, span / 2, timeOptions);
    if (duration !== undefined) {
      ctx.textAlign = "right";
      drawText(ctx, clock(duration), end, timeY, span / 2, timeOptions);
    }
  }
  return canvas;
}

export function renderSeamTest(paired: boolean, phase = 0, event = ""): Canvas {
  const width = paired ? panelWidth * 2 : panelWidth;
  const canvas = createCanvas(width, panelHeight);
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, "#0a3543");
  gradient.addColorStop(0.5, "#313864");
  gradient.addColorStop(1, "#6a2850");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, panelHeight);
  ctx.strokeStyle = "#aaf6dc";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 89);
  ctx.lineTo(width, 13);
  ctx.stroke();
  ctx.strokeStyle = "#f4c67f";
  ctx.strokeRect(width / 2 - 25, 14, 50, 14);
  ctx.beginPath();
  ctx.ellipse(width / 2, 61, 30, 12, 0, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = "#ffe7ba";
  ctx.fillRect((Math.abs(phase % 13) + 1) * (width / 14) - 3, 93, 6, 5);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = `700 14px ${fontFamily}`;
  ctx.fillText("ALIGNMENT", width / 2, 45);
  ctx.font = `600 11px ${fontFamily}`;
  ctx.fillText(event || "Rotate, press or tap either dial", width / 2, 84);
  return canvas;
}

export function splitPanels(composite: Canvas): [Canvas, Canvas] {
  if (composite.width !== panelWidth * 2 || composite.height !== panelHeight) throw new RangeError("Expected a 400 × 100 composition.");
  const left = createCanvas(panelWidth, panelHeight);
  const right = createCanvas(panelWidth, panelHeight);
  left.getContext("2d").drawImage(composite, 0, 0);
  right.getContext("2d").drawImage(composite, -panelWidth, 0);
  return [left, right];
}

export function displayKey(view: PlaybackView, settings: Settings, now: number, pauseVisible = true): string {
  const { snapshot } = view;
  const position = progressAt(snapshot, now);
  const duration = snapshot.track?.duration;
  return JSON.stringify([
    snapshot.state, snapshot.issue, snapshot.track, settings.showAlbum, settings.showProgress, settings.showTimes, settings.adaptive,
    snapshot.state === "paused" && snapshot.track ? pauseVisible : null,
    snapshot.track && position !== undefined && settings.showTimes ? Math.floor(position) : null,
    duration && position !== undefined && settings.showProgress ? Math.round(position / duration * 280) : null,
    duration && position !== undefined && settings.showProgress ? Math.round(position / duration * 114) : null,
  ]);
}
