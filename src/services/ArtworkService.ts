import { createCanvas, loadImage, type Canvas } from "@napi-rs/canvas";

export async function decodeArtwork(bytes: Buffer): Promise<Canvas | undefined> {
  try {
    const image = await loadImage(bytes);
    if (!image.width || !image.height) return;
    const size = 160;
    const square = Math.min(image.width, image.height);
    const canvas = createCanvas(size, size);
    canvas.getContext("2d").drawImage(image, (image.width - square) / 2, (image.height - square) / 2, square, square, 0, 0, size, size);
    return canvas;
  } catch {
    // Unsupported or corrupt artwork falls back to the local illustration.
  }
}

interface CacheEntry {
  image?: Canvas;
  expires: number;
}

export class ArtworkCache {
  readonly #entries = new Map<string, CacheEntry>();

  lookup(id: string, now: number): CacheEntry | undefined {
    const entry = this.#entries.get(id);
    if (!entry) return;
    this.#entries.delete(id);
    if (entry.expires <= now) return;
    this.#entries.set(id, entry);
    return entry;
  }

  remember(id: string, image: Canvas | undefined, expires: number): void {
    this.#entries.delete(id);
    this.#entries.set(id, { image, expires });
    if (this.#entries.size > 12) this.#entries.delete(this.#entries.keys().next().value!);
  }
}
