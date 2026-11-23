/** Which M3 accent family colours a tile, banner or card. See styles/tones.css. */
export type Tone = "primary" | "secondary" | "tertiary";

export function toneClassName(tone: Tone): string {
  return `tone-${tone}`;
}
