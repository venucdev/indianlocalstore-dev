import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { buildPolicy, inlineScripts, withPolicy } from "./add-csp";

const THEME = `(function(){document.documentElement.dataset.theme="dark"})();`;
const PAGE = [
  `<!DOCTYPE html><html><head><meta charSet="utf-8"/>`,
  `<link rel="modulepreload" href="/assets/root.js"/>`,
  `<script>${THEME}</script></head><body>`,
  `<script>window.__reactRouterContext = {};</script>`,
  `<script type="module" async="">import "/assets/manifest.js";</script>`,
  `<script src="/assets/other.js"></script>`,
  `</body></html>`,
].join("");

const sha256 = (text: string) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;
const directive = (policy: string, name: string) =>
  policy
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name} `)) ?? "";

describe("inlineScripts", () => {
  it("finds every script written into the page, and none loaded from a file", () => {
    expect(inlineScripts(PAGE)).toEqual([
      THEME,
      "window.__reactRouterContext = {};",
      'import "/assets/manifest.js";',
    ]);
  });
});

describe("buildPolicy", () => {
  const policy = buildPolicy({ scripts: inlineScripts(PAGE), env: {} });

  it("allows exactly the page's own scripts, the site's files and Razorpay's checkout", () => {
    const scripts = directive(policy, "script-src");

    expect(scripts).toContain("'self'");
    expect(scripts).toContain(sha256(THEME));
    expect(scripts).toContain(sha256("window.__reactRouterContext = {};"));
    expect(scripts).toContain("https://checkout.razorpay.com");
    expect(scripts).not.toContain("unsafe-inline");
    expect(scripts).not.toContain("unsafe-eval");
  });

  it("lets in the fonts, pictures, uploads and payment window the site uses", () => {
    expect(directive(policy, "style-src")).toContain("https://fonts.googleapis.com");
    expect(directive(policy, "font-src")).toContain("https://fonts.gstatic.com");
    expect(directive(policy, "img-src")).toContain("https://res.cloudinary.com");
    expect(directive(policy, "connect-src")).toContain("https://api.cloudinary.com");
    expect(directive(policy, "frame-src")).toContain("https://api.razorpay.com");
  });

  it("shuts the doors nothing uses", () => {
    expect(directive(policy, "default-src")).toBe("default-src 'self'");
    expect(directive(policy, "object-src")).toBe("object-src 'none'");
    expect(directive(policy, "base-uri")).toBe("base-uri 'self'");
    expect(directive(policy, "form-action")).toBe("form-action 'self'");
  });

  it("lets error reports through to the Sentry address the build was given", () => {
    const withSentry = buildPolicy({
      scripts: [],
      env: { VITE_SENTRY_DSN: "https://abc123@o4507.ingest.de.sentry.io/4508" },
    });

    expect(directive(withSentry, "connect-src")).toContain("https://o4507.ingest.de.sentry.io");
  });

  it("allows a stand-in Razorpay (the demo's mock server) when the build points at one", () => {
    const demo = buildPolicy({
      scripts: [],
      env: { VITE_RAZORPAY_SCRIPT_URL: "http://192.168.1.20:4010/mock/razorpay/checkout.js" },
    });

    for (const name of ["script-src", "frame-src", "connect-src", "img-src"]) {
      expect(directive(demo, name)).toContain("http://192.168.1.20:4010");
    }
  });
});

describe("withPolicy", () => {
  it("puts the policy at the top of the head, before any script runs", () => {
    const page = withPolicy(PAGE, "default-src 'self'");

    const meta = page.indexOf(`<meta http-equiv="Content-Security-Policy"`);
    expect(meta).toBeGreaterThan(page.indexOf(`<meta charSet="utf-8"/>`));
    expect(meta).toBeLessThan(page.indexOf("<script"));
  });

  it("replaces an earlier policy instead of adding a second one", () => {
    const twice = withPolicy(withPolicy(PAGE, "default-src 'self'"), "default-src 'none'");

    expect(twice.match(/Content-Security-Policy/g)).toHaveLength(1);
    expect(twice).toContain(`content="default-src 'none'"`);
  });

  it("refuses a page with no character-set tag to anchor on", () => {
    expect(() => withPolicy("<html><head></head></html>", "default-src 'self'")).toThrow();
  });
});
