import type { Canvas } from "@napi-rs/canvas";
import { sameTrack, unavailable, type CommandResult, type MediaProvider, type PlaybackCommand, type PlaybackSnapshot } from "../providers/MediaProvider.ts";
import { ArtworkCache, decodeArtwork } from "./ArtworkService.ts";

export interface PlaybackView {
  snapshot: PlaybackSnapshot;
  artwork?: Canvas;
}

type Listener = (view: PlaybackView) => void;

export interface PlaybackTiming {
  now(): number;
  schedule(run: () => void, delay: number): ReturnType<typeof setTimeout>;
  cancel(timer: ReturnType<typeof setTimeout>): void;
}

const timings: PlaybackTiming = {
  now: () => performance.now(),
  schedule: (run, delay) => setTimeout(run, delay).unref(),
  cancel: timer => clearTimeout(timer),
};
const artworkRetryDelay = 10_000;

interface PendingCommand {
  command: PlaybackCommand;
  result: (result: CommandResult) => void;
  canRun: () => boolean;
}

export class PlaybackStateService {
  readonly #provider: MediaProvider;
  readonly #emit: Listener;
  readonly #timing: PlaybackTiming;
  readonly #artwork = new ArtworkCache();
  readonly #pending: PendingCommand[] = [];
  #session: AbortController | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #busy = false;
  #readDue = true;
  #nextReadAt = 0;
  #failures = 0;
  #view: PlaybackView = { snapshot: { state: "unknown", capturedAt: 0, capabilities: { open: true } } };

  constructor(provider: MediaProvider, emit: Listener, timing = timings) {
    this.#provider = provider;
    this.#emit = emit;
    this.#timing = timing;
  }

  get view(): PlaybackView {
    return this.#view;
  }

  setVisible(visible: boolean): void {
    if (visible === !!this.#session) return;
    if (visible) {
      this.#session = new AbortController();
      this.#readDue = true;
      this.#failures = 0;
    } else {
      this.#session?.abort();
      this.#session = undefined;
      this.#clearTimer();
      for (const item of this.#pending.splice(0)) item.result("changed");
      this.#view = { snapshot: { state: "unknown", capturedAt: this.#timing.now(), capabilities: { open: true } } };
    }
    this.#kick();
  }

  refresh(): void {
    this.#readDue = true;
    this.#kick();
  }

  execute(command: PlaybackCommand, canRun = () => true): Promise<CommandResult> {
    if (!this.#session || this.#pending.length >= 6) return Promise.resolve("changed");
    return new Promise(resolve => {
      this.#pending.push({ command, result: resolve, canRun });
      this.#kick();
    });
  }

  #clearTimer(): void {
    if (this.#timer !== undefined) this.#timing.cancel(this.#timer);
    this.#timer = undefined;
  }

  #kick(): void {
    const session = this.#session;
    if (!session || this.#busy) return;
    this.#clearTimer();
    this.#busy = true;
    void this.#work(session.signal).finally(() => {
      this.#busy = false;
      if (this.#session !== session || this.#pending.length || this.#readDue) {
        this.#kick();
      } else {
        this.#timer = this.#timing.schedule(() => {
          this.#timer = undefined;
          this.refresh();
        }, Math.max(0, this.#nextReadAt - this.#timing.now()));
      }
    });
  }

  async #work(signal: AbortSignal): Promise<void> {
    const item = this.#pending.shift();
    if (item) {
      let result: CommandResult = "unsupported";
      const { snapshot } = this.#view;
      const { command } = item;
      if (!item.canRun() || (command.kind === "seek" && !sameTrack(snapshot.track, command.track))) {
        result = "changed";
      } else if (snapshot.capabilities[command.kind]) {
        try {
          result = await this.#provider.command(command, signal);
        } catch {
          result = "unavailable";
        }
      }
      item.result(signal.aborted ? "changed" : result);
      if (signal.aborted) return;
      if (result === "permission" || result === "notRunning" || result === "timeout" || result === "unavailable") {
        this.#setView({ snapshot: unavailable(result, this.#timing.now()) });
      }
      if (result !== "unsupported") this.#readDue = true;
    }
    // Reconcile after each command before the next command can use its capabilities.
    if (this.#readDue) {
      this.#readDue = false;
      let snapshot: PlaybackSnapshot;
      try {
        snapshot = await this.#provider.read(signal);
      } catch {
        snapshot = unavailable("unavailable", this.#timing.now());
      }
      if (signal.aborted) return;
      this.#failures = snapshot.state === "unavailable" ? this.#failures + 1 : 0;
      this.#nextReadAt = this.#timing.now() + this.#pollDelay(snapshot);
      const id = snapshot.capabilities.artwork ? snapshot.track?.id : undefined;
      const art = id ? this.#artwork.lookup(id, this.#timing.now()) : undefined;
      this.#setView({ snapshot, artwork: art?.image });
      if (!id || art || this.#pending.length) return;
      let image: Canvas | undefined;
      try {
        const buffer = await this.#provider.readArtwork(id, signal);
        if (buffer && !signal.aborted) image = await decodeArtwork(buffer);
      } catch {
        // Retry failed reads on the same schedule as missing covers.
      }
      if (signal.aborted) return;
      // Music can expose the cover after reporting the track. Use the cache to space out retries.
      this.#artwork.remember(id, image, image ? Infinity : this.#timing.now() + artworkRetryDelay);
      if (image) this.#setView({ snapshot, artwork: image });
    }
  }

  #setView(view: PlaybackView): void {
    this.#view = view;
    this.#emit(view);
  }

  #pollDelay(snapshot: PlaybackSnapshot): number {
    if (snapshot.issue === "permission") return 30_000;
    if (snapshot.state === "unavailable") return Math.min(30_000, 3000 * 2 ** Math.min(4, this.#failures - 1));
    if (snapshot.state === "playing") return 1000;
    if (snapshot.state === "unknown") return 1000;
    return 2500;
  }
}
