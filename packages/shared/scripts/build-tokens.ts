/**
 * Turns the brand seed colour into Material 3 colour roles for light and dark themes.
 * Writes tokens.json (for React Native Paper) and the web app's tokens.css.
 * Run with `npm run tokens` from the code/ folder.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  argbFromHex,
  customColor,
  hexFromArgb,
  Hct,
  MaterialDynamicColors,
  DynamicScheme,
  Variant,
} from "@material/material-color-utilities";

const SEED = "#0F7B5F";
const WARNING_SOURCE = "#E8A317";

const here = dirname(fileURLToPath(import.meta.url));
const tokensJsonPath = resolve(here, "../tokens/tokens.json");
const tokensCssPath = resolve(here, "../../../web/app/styles/tokens.css");

const roles = new MaterialDynamicColors();

// Accent roles come from the Expressive scheme (vivid green with a saffron tertiary),
// everything neutral from Tonal Spot so backgrounds stay calm and close to white.
const accentRoles = new Set([
  "primary",
  "onPrimary",
  "primaryContainer",
  "onPrimaryContainer",
  "secondary",
  "onSecondary",
  "secondaryContainer",
  "onSecondaryContainer",
  "tertiary",
  "onTertiary",
  "tertiaryContainer",
  "onTertiaryContainer",
  "inversePrimary",
]);

// One entry per role we expose. The key is the camelCase name used in tokens.json.
const roleReaders = {
  primary: roles.primary(),
  onPrimary: roles.onPrimary(),
  primaryContainer: roles.primaryContainer(),
  onPrimaryContainer: roles.onPrimaryContainer(),
  secondary: roles.secondary(),
  onSecondary: roles.onSecondary(),
  secondaryContainer: roles.secondaryContainer(),
  onSecondaryContainer: roles.onSecondaryContainer(),
  tertiary: roles.tertiary(),
  onTertiary: roles.onTertiary(),
  tertiaryContainer: roles.tertiaryContainer(),
  onTertiaryContainer: roles.onTertiaryContainer(),
  error: roles.error(),
  onError: roles.onError(),
  errorContainer: roles.errorContainer(),
  onErrorContainer: roles.onErrorContainer(),
  background: roles.background(),
  onBackground: roles.onBackground(),
  surface: roles.surface(),
  onSurface: roles.onSurface(),
  surfaceVariant: roles.surfaceVariant(),
  onSurfaceVariant: roles.onSurfaceVariant(),
  surfaceDim: roles.surfaceDim(),
  surfaceBright: roles.surfaceBright(),
  surfaceContainerLowest: roles.surfaceContainerLowest(),
  surfaceContainerLow: roles.surfaceContainerLow(),
  surfaceContainer: roles.surfaceContainer(),
  surfaceContainerHigh: roles.surfaceContainerHigh(),
  surfaceContainerHighest: roles.surfaceContainerHighest(),
  outline: roles.outline(),
  outlineVariant: roles.outlineVariant(),
  inverseSurface: roles.inverseSurface(),
  inverseOnSurface: roles.inverseOnSurface(),
  inversePrimary: roles.inversePrimary(),
  shadow: roles.shadow(),
  scrim: roles.scrim(),
};

type RoleName = keyof typeof roleReaders;
type Palette = Record<
  RoleName | "warning" | "onWarning" | "warningContainer" | "onWarningContainer",
  string
>;

const sourceHct = Hct.fromInt(argbFromHex(SEED));
const warning = customColor(argbFromHex(SEED), {
  name: "warning",
  value: argbFromHex(WARNING_SOURCE),
  blend: true,
});

function scheme(variant: Variant, isDark: boolean): DynamicScheme {
  return new DynamicScheme({
    sourceColorHct: sourceHct,
    variant,
    isDark,
    contrastLevel: 0,
    specVersion: "2025",
  });
}

function buildPalette(isDark: boolean): Palette {
  const accent = scheme(Variant.EXPRESSIVE, isDark);
  const neutral = scheme(Variant.TONAL_SPOT, isDark);

  const palette = {} as Palette;
  for (const [name, reader] of Object.entries(roleReaders)) {
    const source = accentRoles.has(name) ? accent : neutral;
    palette[name as RoleName] = hexFromArgb(reader.getArgb(source));
  }

  // The 2025 Expressive dark scheme uses bright containers on near-black, which reads oddly
  // for a shopping app. Keep its hues but use classic dark tones: role 80, container 30.
  if (isDark) {
    const families = [
      ["primary", accent.primaryPalette],
      ["secondary", accent.secondaryPalette],
      ["tertiary", accent.tertiaryPalette],
    ] as const;
    for (const [family, tonal] of families) {
      const on = `on${family[0].toUpperCase()}${family.slice(1)}` as RoleName;
      palette[family] = hexFromArgb(tonal.tone(80));
      palette[on] = hexFromArgb(tonal.tone(20));
      palette[`${family}Container`] = hexFromArgb(tonal.tone(30));
      palette[`${on}Container` as RoleName] = hexFromArgb(tonal.tone(90));
    }
    palette.inversePrimary = hexFromArgb(accent.primaryPalette.tone(40));
  }

  const custom = isDark ? warning.dark : warning.light;
  palette.warning = hexFromArgb(custom.color);
  palette.onWarning = hexFromArgb(custom.onColor);
  palette.warningContainer = hexFromArgb(custom.colorContainer);
  palette.onWarningContainer = hexFromArgb(custom.onColorContainer);
  return palette;
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function cssBlock(selector: string, palette: Palette, scheme: "light" | "dark"): string {
  const lines = Object.entries(palette).map(
    ([name, hex]) => `  --md-sys-color-${kebab(name)}: ${hex};`,
  );
  return `${selector} {\n  color-scheme: ${scheme};\n${lines.join("\n")}\n}`;
}

const light = buildPalette(false);
const dark = buildPalette(true);

const css = [
  "/* Generated by packages/shared/scripts/build-tokens.ts. Do not edit. */",
  cssBlock(":root", light, "light"),
  cssBlock(':root[data-theme="dark"]', dark, "dark"),
  `@media (prefers-color-scheme: dark) {\n${cssBlock(
    ':root:not([data-theme="light"])',
    dark,
    "dark",
  )
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n")}\n}`,
  "",
].join("\n\n");

mkdirSync(dirname(tokensJsonPath), { recursive: true });
mkdirSync(dirname(tokensCssPath), { recursive: true });
writeFileSync(tokensJsonPath, `${JSON.stringify({ seed: SEED, light, dark }, null, 2)}\n`);
writeFileSync(tokensCssPath, css);

console.log(`Wrote ${tokensJsonPath}\nWrote ${tokensCssPath}`);
