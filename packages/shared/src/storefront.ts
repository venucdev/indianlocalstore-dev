// Small rules for how shops and products are shown when they have no picture yet.

/** Up to two letters standing for a name, like a shop sign: "Lakshmi Kirana Stores" is "LK". */
export function monogram(name: string): string {
  const letters = name
    .split(/\s+/)
    .filter((word) => /^\p{L}/u.test(word))
    .slice(0, 2)
    .map((word) => Array.from(word)[0].toLocaleUpperCase("en-IN"));
  return letters.length > 0 ? letters.join("") : "?";
}

/**
 * Whether unrated shops in a list should carry a "New" badge. When none of them has a rating yet,
 * the badge would be on every card and tell them apart from nothing, so it is left off.
 */
export function showsNewBadges(shops: ReadonlyArray<{ rating: number | null }>): boolean {
  return shops.some((shop) => shop.rating !== null);
}
