/** Which M3 accent family colours a tile, banner or card. See styles/tones.css. */
export type Tone = "primary" | "secondary" | "tertiary";

const TONES: Tone[] = ["primary", "tertiary", "secondary"];

export function toneClassName(tone: Tone): string {
  return `tone-${tone}`;
}

/** Shops and products carry no colour of their own, so one is picked from a stable key. */
export function toneForKey(key: string): Tone {
  let hash = 0;
  for (const char of key) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return TONES[hash % TONES.length];
}
