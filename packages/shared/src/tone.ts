/** Which accent family colours a tile, banner or card. */
export type Tone = "primary" | "secondary" | "tertiary" | "blue" | "rose";

// Green, amber, sky and rose: soft colours that sit well side by side. (The grey "secondary" tone
// still exists for neutral uses but is left out here, because a grey card top looks blank.)
const TONES: Tone[] = ["primary", "tertiary", "blue", "rose"];

/** Shops and products carry no colour of their own, so one is picked from a stable key. */
export function toneForKey(key: string): Tone {
  // FNV-1a, with a final fold, so similar names still land on different colours.
  let hash = 2166136261;
  for (const char of key) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  // `>>> 0` keeps it an unsigned number; a negative one would index outside the list.
  hash = (hash ^ (hash >>> 15)) >>> 0;
  return TONES[hash % TONES.length];
}

/** Categories carry no colour of their own, so tiles take turns to keep a grid lively. */
export function toneForIndex(index: number): Tone {
  return TONES[index % TONES.length];
}
