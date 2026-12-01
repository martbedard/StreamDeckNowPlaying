import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { unavailable, type CommandResult, type MediaProvider, type PlaybackCommand, type PlaybackIssue, type PlaybackSnapshot, type Track } from "./MediaProvider.ts";

const execute = promisify(execFile);
const transport = { play: true, pause: true, toggle: true, next: true, previous: true, open: true };
const maxArtwork = 8 * 1024 * 1024;

export class MusicError extends Error {
  readonly issue: PlaybackIssue;

  constructor(issue: PlaybackIssue) {
    super(issue);
    this.issue = issue;
  }
}

export function classifyMusicError(error: unknown): PlaybackIssue {
  if (error instanceof MusicError) return error.issue;
  if (typeof error !== "object" || error === null) return "unavailable";
  const failure = error as { stderr?: unknown; killed?: boolean; signal?: string; code?: string };
  const stderr = typeof failure.stderr === "string" ? failure.stderr : "";
  if (/\(-1743\)|\(-1744\)/.test(stderr)) return "permission";
  if (/\(-600\)|\(-609\)/.test(stderr)) return "notRunning";
  if (failure.killed || failure.signal === "SIGKILL" || /\(-1712\)/.test(stderr)) return "timeout";
  return "unavailable";
}

function record(stdout: string): Record<string, unknown> {
  const payload: unknown = JSON.parse(stdout);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new MusicError("unavailable");
  return payload as Record<string, unknown>;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 8192) : undefined;
}

function nonnegative(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

export function parseMusicSnapshot(stdout: string, capturedAt: number): PlaybackSnapshot {
  const data = record(stdout);
  if (data.status === "notRunning") return unavailable("notRunning", capturedAt);
  if (data.status === "changed") return { state: "unknown", capturedAt, capabilities: transport };
  const { state } = data;
  if (state !== "playing" && state !== "paused" && state !== "stopped" && state !== "unknown") throw new MusicError("unavailable");
  if (state === "stopped") return { state, capturedAt, capabilities: transport };

  const id = typeof data.id === "string" && /^(?:persistent:[a-f0-9]{1,32}|database:[0-9]{1,12})$/i.test(data.id)
    && !/^(?:persistent|database):0+$/.test(data.id) ? data.id : undefined;
  const title = text(data.title);
  const duration = nonnegative(data.duration) || undefined;
  const position = nonnegative(data.position);
  const track: Track = { id, title, artist: text(data.artist), album: text(data.album), duration };
  return {
    state,
    track: Object.values(track).some(value => value !== undefined) ? track : undefined,
    position,
    capturedAt,
    capabilities: {
      ...transport,
      seek: (state === "playing" || state === "paused") && duration !== undefined && position !== undefined && !!(id || title),
      artwork: id !== undefined,
    },
  };
}

export function parseArtworkDescriptor(stdout: string): Buffer | undefined {
  const descriptor = stdout.trim();
  if (descriptor === "missing value" || descriptor === '"changed"') return;
  const hex = /^«data [\s\S]{4}([a-f0-9]+)»$/i.exec(descriptor)?.[1];
  if (!hex || hex.length % 2 || hex.length > maxArtwork * 2) return;
  const bytes = Buffer.from(hex, "hex");
  if (artworkFormat(bytes)) return bytes;
}

export function artworkFormat(bytes: Buffer): string | undefined {
  if (bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "PNG";
  if (bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) return "JPEG";
  if (bytes.toString("ascii", 0, 4) === "GIF8") return "GIF";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "WebP";
}

export type ScriptRunner = (operation: string, args: string[], signal: AbortSignal) => Promise<string>;

export class AppleMusicProvider implements MediaProvider {
  readonly id = "appleMusic";
  readonly #run: ScriptRunner;
  readonly #open: (signal: AbortSignal) => Promise<unknown>;

  constructor(scriptPath: string, run?: ScriptRunner, open?: (signal: AbortSignal) => Promise<unknown>) {
    this.#run = run ?? (async (operation, args, signal) => {
      const artwork = operation === "artwork";
      const { stdout } = await execute("/usr/bin/osascript", [
        ...(artwork ? ["-s", "s"] : []), scriptPath, operation, ...args,
      ], { signal, timeout: 4500, killSignal: "SIGKILL", maxBuffer: artwork ? maxArtwork * 2 + 128 : 64 * 1024 });
      return stdout;
    });
    this.#open = open ?? (signal => execute("/usr/bin/open", ["-b", "com.apple.Music"], { signal, timeout: 4500, killSignal: "SIGKILL" }));
  }

  async read(signal: AbortSignal): Promise<PlaybackSnapshot> {
    try {
      const stdout = await this.#run("snapshot", [], signal);
      return parseMusicSnapshot(stdout, performance.now());
    } catch (error) {
      return unavailable(classifyMusicError(error));
    }
  }

  async readArtwork(id: string, signal: AbortSignal): Promise<Buffer | undefined> {
    const stdout = await this.#run("artwork", [id], signal).catch(error => {
      throw new MusicError(classifyMusicError(error));
    });
    if (stdout.trim() === '"changed"') return;
    return parseArtworkDescriptor(stdout);
  }

  async command(command: PlaybackCommand, signal: AbortSignal): Promise<CommandResult> {
    try {
      if (command.kind === "open") {
        await this.#open(signal);
        return "ok";
      }
      if (command.kind === "seek" && (!Number.isSafeInteger(command.seconds) || command.seconds === 0)) return "unsupported";
      const args = command.kind === "seek" ? [String(command.seconds), command.track.id ?? "", command.track.title ?? ""] : [];
      const { status } = record(await this.#run(command.kind, args, signal));
      if (status === "notRunning" || status === "unsupported" || status === "changed") return status;
      return status === undefined ? "ok" : "unavailable";
    } catch (error) {
      const stderr = (error as { stderr?: unknown } | null)?.stderr;
      if (typeof stderr === "string" && /\(-1708\)|\(-1717\)|\(-10006\)/.test(stderr)) return "unsupported";
      if (command.kind === "seek" && typeof stderr === "string" && /\(-1728\)/.test(stderr)) return "changed";
      return classifyMusicError(error);
    }
  }
}
