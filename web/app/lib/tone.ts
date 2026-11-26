import type { Tone } from "@ils/shared";

export { toneForKey } from "@ils/shared";
export type { Tone };

export function toneClassName(tone: Tone): string {
  return `tone-${tone}`;
}
