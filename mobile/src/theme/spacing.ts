/** The same 4-point scale as the web's --app-space-* tokens. */
export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
} as const;

/** Corner radii from the M3 shape scale, matching the web. */
export const radius = {
  small: 8,
  medium: 12,
  large: 16,
  extraLarge: 28,
  full: 999,
} as const;
