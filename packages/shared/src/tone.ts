/** Which accent family colours a tile, banner or card. */
export type Tone = "primary" | "secondary" | "tertiary" | "blue" | "rose";

// Mint, mango, sky, rose and peach: soft colours that sit well side by side.
const TONES: Tone[] = ["primary", "tertiary", "blue", "rose", "secondary"];

/** Shops and products carry no colour of their own, so one is picked from a stable key. */
export function toneForKey(key: string): Tone {
  let hash = 0;
  for (const char of key) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return TONES[hash % TONES.length];
}

/** Categories carry no colour of their own, so tiles take turns to keep a grid lively. */
export function toneForIndex(index: number): Tone {
  return TONES[index % TONES.length];
}
