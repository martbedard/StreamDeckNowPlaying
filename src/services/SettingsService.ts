export interface Settings {
  pairing: boolean;
  group: string;
  showAlbum: boolean;
  showProgress: boolean;
  showTimes: boolean;
  adaptive: boolean;
  seamTest: boolean;
  seekStep: number;
}

export function readSettings(value: unknown): Settings {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const group = typeof raw.group === "string" ? raw.group.trim() : "";
  return {
    pairing: raw.pairing !== false,
    group: /^[a-z0-9_-]{0,24}$/i.test(group) ? group.toLowerCase() : "",
    showAlbum: raw.showAlbum !== false,
    showProgress: raw.showProgress !== false,
    showTimes: raw.showTimes !== false,
    adaptive: raw.adaptive === true,
    seamTest: raw.seamTest === true,
    seekStep: typeof raw.seekStep === "number" && [2, 5, 10, 15, 30].includes(raw.seekStep) ? raw.seekStep : 5,
  };
}
