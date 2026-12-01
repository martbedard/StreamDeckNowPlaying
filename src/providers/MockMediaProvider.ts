import { progressAt, sameTrack, type CommandResult, type MediaProvider, type PlaybackCommand, type PlaybackSnapshot } from "./MediaProvider.ts";

export class MockMediaProvider implements MediaProvider {
  readonly id = "mock";
  readonly #snapshots: readonly PlaybackSnapshot[];
  readonly #artwork: ReadonlyMap<string, Buffer>;
  readonly #now: () => number;
  #index = 0;
  #state: PlaybackSnapshot["state"] | undefined;
  #position: number | undefined;
  #anchor: number;
  #error: Error | undefined;

  constructor(snapshots: readonly PlaybackSnapshot[], artwork = new Map<string, Buffer>(), now = () => performance.now()) {
    if (!snapshots.length) throw new RangeError("Provide at least one mock playback snapshot.");
    this.#snapshots = snapshots;
    this.#artwork = artwork;
    this.#now = now;
    this.#anchor = now();
  }

  select(index: number): void {
    this.#index = ((index % this.#snapshots.length) + this.#snapshots.length) % this.#snapshots.length;
    this.#state = undefined;
    this.#position = undefined;
    this.#anchor = this.#now();
  }

  setError(error?: Error): void {
    this.#error = error;
  }

  async read(signal: AbortSignal): Promise<PlaybackSnapshot> {
    signal.throwIfAborted();
    if (this.#error) throw this.#error;
    const sample = this.#snapshots[this.#index]!;
    const now = this.#now();
    const current = { ...sample, state: this.#state ?? sample.state, position: this.#position ?? sample.position, capturedAt: this.#anchor };
    return { ...current, position: progressAt(current, now), capturedAt: now };
  }

  async readArtwork(id: string, signal: AbortSignal): Promise<Buffer | undefined> {
    const sample = await this.read(signal);
    return sample.track?.id === id ? this.#artwork.get(id) : undefined;
  }

  async command(command: PlaybackCommand, signal: AbortSignal): Promise<CommandResult> {
    const sample = await this.read(signal);
    if (!sample.capabilities[command.kind]) return "unsupported";
    switch (command.kind) {
      case "next":
        this.select(this.#index + 1);
        break;
      case "previous":
        this.select(this.#index - 1);
        break;
      case "play":
      case "pause":
      case "toggle":
        this.#anchor = this.#now();
        this.#position = sample.position;
        this.#state = command.kind === "pause" || (command.kind === "toggle" && sample.state === "playing") ? "paused" : "playing";
        break;
      case "seek":
        if (!sameTrack(sample.track, command.track)) return "changed";
        if (sample.position === undefined || sample.track?.duration === undefined) return "unsupported";
        this.#anchor = this.#now();
        this.#position = Math.max(0, Math.min(sample.track.duration, sample.position + command.seconds));
        break;
    }
    return "ok";
  }
}
