// Adds a Content-Security-Policy to the built site (build/client/index.html), so a script injected
// into a page can't run, load code from elsewhere, or send what it finds to another site.
//
// React Router writes a few small scripts straight into index.html, and they change with every
// build. So the policy can't be a fixed header in vercel.json or render.yaml: it is worked out
// here after each build, allowing exactly those scripts by their hash, and placed in a <meta> tag
// at the top of the page, which works on any host. `npm run build` runs this after the build.
//
// Origins the site talks to, beyond itself:
// - fonts.googleapis.com / fonts.gstatic.com: the text and icon fonts
// - checkout.razorpay.com, api.razorpay.com (*.razorpay.com): the payment window
// - res.cloudinary.com: product and shop pictures; api.cloudinary.com: photo uploads
// - the Sentry address in VITE_SENTRY_DSN, when error reports are switched on
// - the origin of VITE_RAZORPAY_SCRIPT_URL, when a build points at a stand-in (the demo's mock)
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

type Env = Record<string, string | undefined>;

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const POLICY_META = /<meta http-equiv="Content-Security-Policy" content="[^"]*"\/>/;
const CHARSET_META = /<meta charSet="utf-8"\/>/i;

/** The text of every script written into the page (not the ones loaded from a file). */
export function inlineScripts(html: string): string[] {
  return [...html.matchAll(SCRIPT)]
    .filter(([, attributes]) => !/\bsrc\s*=/i.test(attributes))
    .map(([, , body]) => body);
}

const hash = (script: string) =>
  `'sha256-${createHash("sha256").update(script, "utf8").digest("base64")}'`;

function originOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

export function buildPolicy({ scripts, env }: { scripts: string[]; env: Env }): string {
  const sentry = originOf(env.VITE_SENTRY_DSN);
  const standIn = originOf(env.VITE_RAZORPAY_SCRIPT_URL);
  const extra = (...origins: (string | undefined)[]) =>
    origins.filter((origin): origin is string => Boolean(origin));

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      ...scripts.map(hash),
      "https://checkout.razorpay.com",
      ...extra(standIn),
    ],
    // React sets style attributes, and the payment window adds its own styles.
    "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    "font-src": ["'self'", "https://fonts.gstatic.com"],
    "img-src": [
      "'self'",
      "data:",
      "blob:",
      "https://res.cloudinary.com",
      "https://*.razorpay.com",
      ...extra(standIn),
    ],
    "connect-src": [
      "'self'",
      "https://api.cloudinary.com",
      "https://*.razorpay.com",
      ...extra(sentry, standIn),
    ],
    "frame-src": ["https://api.razorpay.com", "https://checkout.razorpay.com", ...extra(standIn)],
    "worker-src": ["'self'"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
  };
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${[...new Set(sources)].join(" ")}`)
    .join("; ");
}

/** The page with the policy as the first thing after its character set, before any script. */
export function withPolicy(html: string, policy: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}"/>`;
  const without = html.replace(POLICY_META, "");
  if (!CHARSET_META.test(without)) {
    throw new Error('index.html has no <meta charSet="utf-8"/> to put the policy after.');
  }
  return without.replace(CHARSET_META, (charset) => `${charset}${meta}`);
}

async function main() {
  const web = join(dirname(fileURLToPath(import.meta.url)), "..");
  const page = join(web, "build", "client", "index.html");
  // The same VITE_ values the build saw: .env files, then the environment on top.
  const { loadEnv } = await import("vite");
  const env = { ...loadEnv("production", web, "VITE_"), ...process.env };

  const html = readFileSync(page, "utf8").replace(POLICY_META, "");
  const policy = buildPolicy({ scripts: inlineScripts(html), env });
  writeFileSync(page, withPolicy(html, policy));
  console.log(`Content-Security-Policy added to ${page}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
