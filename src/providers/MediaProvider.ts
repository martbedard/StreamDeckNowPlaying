export type PlaybackState = "playing" | "paused" | "stopped" | "unknown" | "unavailable";
export type PlaybackIssue = "notRunning" | "permission" | "timeout" | "unavailable";
export type Transport = "play" | "pause" | "toggle" | "next" | "previous" | "open";
export type CommandResult = "ok" | "unsupported" | "changed" | PlaybackIssue;

export interface Track {
  id?: string;
  title?: string;
  artist?: string;
  album?: string;
  duration?: number;
}

export interface PlaybackSnapshot {
  state: PlaybackState;
  track?: Track;
  position?: number;
  capturedAt: number;
  issue?: PlaybackIssue;
  capabilities: Readonly<Partial<Record<Transport | "seek" | "artwork", boolean>>>;
}

export type PlaybackCommand = { kind: Transport } | { kind: "seek"; seconds: number; track: Track };

export interface MediaProvider {
  readonly id: string;
  read(signal: AbortSignal): Promise<PlaybackSnapshot>;
  readArtwork(id: string, signal: AbortSignal): Promise<Buffer | undefined>;
  command(command: PlaybackCommand, signal: AbortSignal): Promise<CommandResult>;
}

export function unavailable(issue: PlaybackIssue, now = performance.now()): PlaybackSnapshot {
  return { state: "unavailable", issue, capturedAt: now, capabilities: { open: true } };
}

export function progressAt(snapshot: PlaybackSnapshot, now: number): number | undefined {
  if (snapshot.position === undefined) return;
  const elapsed = snapshot.state === "playing" ? Math.max(0, now - snapshot.capturedAt) / 1000 : 0;
  return Math.max(0, Math.min(snapshot.position + elapsed, snapshot.track?.duration ?? Infinity));
}

export function sameTrack(a: Track | undefined, b: Track | undefined): boolean {
  if (!a || !b) return a === b;
  if (a.id || b.id) return a.id === b.id;
  return a.title === b.title && a.artist === b.artist && a.album === b.album && a.duration === b.duration;
}
