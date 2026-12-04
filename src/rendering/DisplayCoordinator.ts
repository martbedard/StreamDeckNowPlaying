import type { Canvas } from "@napi-rs/canvas";
import { type MediaProvider, type PlaybackCommand, type Track } from "../providers/MediaProvider.ts";
import { PlaybackStateService } from "../services/PlaybackStateService.ts";
import { readSettings, type Settings } from "../services/SettingsService.ts";
import { displayKey, renderDisplay, renderSeamTest, splitPanels } from "./NowPlayingRenderer.ts";

export type PanelRole = "primary" | "companion";

export interface Panel {
  id: string;
  device: string;
  column: number;
  row: number;
  role: PanelRole;
  settings: Settings;
}

interface VisiblePanel extends Panel {
  send(image: string): Promise<void>;
  alert(): Promise<void>;
  lastImage?: string;
  lastSkip?: number;
  seekTimer?: ReturnType<typeof setTimeout>;
  seekTicks: number;
  seekTrack?: Track;
  phase: number;
  event: string;
}

type Group<T> = [T] | [T, T];
const pauseOnMs = 1100;
const pauseCycleMs = 1800;

export function groupPanels<T extends Panel>(panels: Iterable<T>): Group<T>[] {
  const bySlot = new Map<string, T[]>();
  const placed = [...panels];
  const key = (panel: Panel, offset = 0) => JSON.stringify([panel.device, panel.row, panel.column + offset]);
  for (const panel of placed) {
    const slot = key(panel);
    const entries = bySlot.get(slot) ?? [];
    entries.push(panel);
    bySlot.set(slot, entries);
  }
  const paired = new Set<T>();
  const result: Group<T>[] = [];
  for (const left of placed) {
    if (left.role !== "primary" || !left.settings.pairing || bySlot.get(key(left))?.length !== 1) continue;
    const nextSlot = bySlot.get(key(left, 1));
    const right = nextSlot?.length === 1 ? nextSlot[0] : undefined;
    if (right?.role !== "companion" || !right.settings.pairing || right.settings.group !== left.settings.group) continue;
    paired.add(left);
    paired.add(right);
    result.push([left, right]);
  }
  for (const panel of placed) if (!paired.has(panel)) result.push([panel]);
  return result;
}

interface Frame {
  key: string;
  artwork?: Canvas;
  images: string[];
}

export class DisplayCoordinator {
  readonly #panels = new Map<string, VisiblePanel>();
  readonly #playback: PlaybackStateService;
  readonly #frames = new Map<string, Frame>();
  readonly #offline = new Set<string>();
  readonly #report: (event: string) => void;
  #groups: Group<VisiblePanel>[] = [];
  #topologyTimer?: ReturnType<typeof setTimeout>;
  #displayTimer?: ReturnType<typeof setTimeout>;
  #pausedAt?: number;
  #dirty = false;
  #drawing = false;

  constructor(provider: MediaProvider, report: (event: string) => void) {
    this.#report = report;
    this.#playback = new PlaybackStateService(provider, () => this.#invalidate());
  }

  appear(panel: Omit<Panel, "settings"> & { settings: unknown; send: VisiblePanel["send"]; alert: VisiblePanel["alert"] }): void {
    const previous = this.#panels.get(panel.id);
    if (previous) this.#cancelSeek(previous);
    this.#panels.set(panel.id, { ...panel, settings: readSettings(panel.settings), seekTicks: 0, phase: 0, event: "" });
    this.#topologyChanged();
  }

  disappear(id: string): void {
    const panel = this.#panels.get(id);
    if (!panel) return;
    this.#cancelSeek(panel);
    this.#panels.delete(id);
    if (![...this.#panels.values()].some(other => other.device === panel.device)) this.#offline.delete(panel.device);
    this.#topologyChanged();
  }

  deviceConnected(device: string, connected: boolean): void {
    const affected = [...this.#panels.values()].filter(panel => panel.device === device);
    if (!affected.length) return;
    if (connected) this.#offline.delete(device);
    else this.#offline.add(device);
    for (const panel of affected) {
      this.#cancelSeek(panel);
      panel.lastImage = undefined;
    }
    this.#topologyChanged();
  }

  update(id: string, settings: unknown): void {
    const panel = this.#panels.get(id);
    if (!panel) return;
    this.#cancelSeek(panel);
    panel.settings = readSettings(settings);
    panel.phase = 0;
    panel.event = "";
    this.#topologyChanged();
  }

  refresh(): void {
    this.#playback.refresh();
    this.#invalidate();
  }

  dial(id: string, kind: "rotate" | "down" | "up" | "touch", ticks = 0, held = false): void {
    const panel = this.#panels.get(id);
    if (!panel || this.#offline.has(panel.device)) return;
    const debug = this.#debugSource(panel);
    if (debug) {
      debug.phase += kind === "rotate" ? Math.sign(ticks) : 1;
      const dial = panel.role === "primary" ? "Left" : "Right";
      const detail = kind === "rotate" ? `Dial ${ticks > 0 ? "+" : ""}${ticks}`
        : kind === "down" ? "Press" : kind === "up" ? "Release" : held ? "Hold" : "Tap";
      debug.event = `${dial} · ${detail}`;
      this.#invalidate();
      return;
    }

    if (kind === "down") {
      void this.#command(panel, { kind: "toggle" });
    } else if (kind === "touch" && !held) {
      void this.#command(panel, { kind: "open" });
    } else if (kind === "rotate" && !held && Number.isSafeInteger(ticks) && ticks !== 0) {
      if (panel.role === "primary") {
        const now = performance.now();
        if (panel.lastSkip !== undefined && now - panel.lastSkip < 420) return;
        panel.lastSkip = now;
        void this.#command(panel, { kind: ticks > 0 ? "next" : "previous" });
      } else {
        this.#accumulateSeek(panel, ticks);
      }
    }
  }

  #debugSource(panel: VisiblePanel): VisiblePanel | undefined {
    const groups = this.#topologyTimer === undefined ? this.#groups : groupPanels(this.#availablePanels());
    const primary = groups.find(group => group.includes(panel))?.[0] ?? panel;
    return primary.role === "primary" && primary.settings.seamTest ? primary : undefined;
  }

  #accumulateSeek(panel: VisiblePanel, ticks: number): void {
    const { snapshot } = this.#playback.view;
    if (!snapshot.track || !snapshot.capabilities.seek) {
      void panel.alert().catch(() => this.#report("Could not send dial alert"));
      return;
    }
    if (panel.seekTimer === undefined) {
      panel.seekTrack = snapshot.track;
      panel.seekTimer = setTimeout(() => {
        const { seekTicks, seekTrack } = panel;
        this.#cancelSeek(panel);
        if (seekTrack && seekTicks) void this.#command(panel, { kind: "seek", seconds: seekTicks * panel.settings.seekStep, track: seekTrack });
      }, 110).unref();
    }
    panel.seekTicks = Math.max(-60, Math.min(60, panel.seekTicks + ticks));
  }

  #cancelSeek(panel: VisiblePanel): void {
    clearTimeout(panel.seekTimer);
    panel.seekTimer = undefined;
    panel.seekTicks = 0;
    panel.seekTrack = undefined;
  }

  async #command(panel: VisiblePanel, command: PlaybackCommand): Promise<void> {
    const result = await this.#playback.execute(command, () => {
      return this.#panels.get(panel.id) === panel && !this.#offline.has(panel.device) && !this.#debugSource(panel);
    });
    if (result === "ok" || result === "changed" || this.#panels.get(panel.id) !== panel) return;
    if (command.kind === "open") this.#report("Could not open Apple Music");
    await panel.alert().catch(() => this.#report("Could not send dial alert"));
  }

  #availablePanels(): VisiblePanel[] {
    return [...this.#panels.values()].filter(panel => !this.#offline.has(panel.device));
  }

  #topologyChanged(): void {
    clearTimeout(this.#topologyTimer);
    if (!this.#availablePanels().length) {
      clearTimeout(this.#displayTimer);
      this.#pausedAt = undefined;
      this.#groups = [];
      this.#frames.clear();
      this.#playback.setVisible(false);
      this.#topologyTimer = undefined;
      return;
    }
    // A page transition can yield several appear/disappear messages in either order.
    this.#topologyTimer = setTimeout(() => {
      this.#topologyTimer = undefined;
      this.#groups = groupPanels(this.#availablePanels());
      this.#playback.setVisible(this.#groups.some(group => !this.#debugSource(group[0])));
      this.#invalidate();
    }, 30).unref();
  }

  #invalidate(): void {
    this.#dirty = true;
    if (this.#drawing || this.#topologyTimer !== undefined || !this.#panels.size) return;
    this.#drawing = true;
    queueMicrotask(() => {
      if (this.#topologyTimer !== undefined || !this.#panels.size) {
        this.#drawing = false;
        return;
      }
      this.#dirty = false;
      void this.#draw().catch(() => this.#report("Could not render Stream Deck feedback")).finally(() => {
        this.#drawing = false;
        if (this.#dirty) this.#invalidate();
      });
    });
  }

  async #draw(): Promise<void> {
    clearTimeout(this.#displayTimer);
    const now = performance.now();
    const view = this.#playback.view;
    const { track, state, position } = view.snapshot;
    this.#pausedAt = state === "paused" && track ? (this.#pausedAt ?? now) : undefined;
    const pausePhase = (now - (this.#pausedAt ?? now)) % pauseCycleMs;
    const pauseVisible = pausePhase < pauseOnMs;
    const liveGroups = new Set<string>();
    const sends: Promise<void>[] = [];
    let nextRefresh = Infinity;

    for (const group of this.#groups) {
      const lead = group[0];
      const pair = group.length === 2;
      const debug = this.#debugSource(lead);
      const groupId = JSON.stringify(group.map(panel => panel.id));
      liveGroups.add(groupId);
      const key = debug ? JSON.stringify(["seam", debug.phase, debug.event]) : displayKey(view, lead.settings, now, pauseVisible);
      const artwork = debug ? undefined : view.artwork;
      let frame = this.#frames.get(groupId);
      if (frame?.key !== key || frame.artwork !== artwork) {
        const full = debug ? renderSeamTest(pair, debug.phase, debug.event) : renderDisplay(view, lead.settings, pair, now, pauseVisible);
        const images = (pair ? splitPanels(full) : [full]).map(canvas => canvas.toDataURL("image/png"));
        frame = { key, artwork, images };
        this.#frames.set(groupId, frame);
      }
      if (!debug && this.#pausedAt !== undefined) {
        nextRefresh = (pauseVisible ? pauseOnMs : pauseCycleMs) - pausePhase;
      } else if (!debug && state === "playing" && position !== undefined && track
        && (lead.settings.showTimes || (lead.settings.showProgress && track.duration !== undefined))) {
        nextRefresh = 1000;
      }

      for (const [i, panel] of group.entries()) {
        if (this.#panels.get(panel.id) !== panel || this.#offline.has(panel.device)) continue;
        const image = frame.images[i]!;
        if (panel.lastImage === image) continue;
        sends.push(panel.send(image).then(() => { panel.lastImage = image; }, () => this.#report("Could not send dial feedback")));
      }
    }

    for (const key of this.#frames.keys()) if (!liveGroups.has(key)) this.#frames.delete(key);
    if (Number.isFinite(nextRefresh)) this.#displayTimer = setTimeout(() => this.#invalidate(), Math.ceil(nextRefresh)).unref();
    await Promise.all(sends);
  }
}
