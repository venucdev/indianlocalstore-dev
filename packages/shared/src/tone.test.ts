import { describe, expect, it } from "vitest";

import { toneForIndex, toneForKey, type Tone } from "./tone";

const KNOWN: Tone[] = ["primary", "tertiary", "blue", "rose"];

describe("toneForKey", () => {
  it("always gives a real tone, whatever the key", () => {
    const keys = [
      "",
      "a",
      "fresh-basket",
      "lakshmi-kirana-stores",
      "ಲಕ್ಷ್ಮಿ",
      ...Array.from({ length: 500 }, (_, i) => `shop-${i}-${"x".repeat(i % 17)}`),
    ];
    for (const key of keys) expect(KNOWN).toContain(toneForKey(key));
  });

  it("gives the same tone for the same key", () => {
    expect(toneForKey("sri-sai-medicals")).toBe(toneForKey("sri-sai-medicals"));
  });

  it("spreads many keys across every tone", () => {
    const seen = new Set(Array.from({ length: 200 }, (_, i) => toneForKey(`shop-${i}`)));
    expect([...seen].sort()).toEqual([...KNOWN].sort());
  });
});

describe("toneForIndex", () => {
  it("takes turns through the tones", () => {
    expect([0, 1, 2, 3, 4].map(toneForIndex)).toEqual([...KNOWN, KNOWN[0]]);
  });
});
