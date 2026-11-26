import { chromium } from "playwright-core";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

/** Where screenshots and the finished PDF go. These folders are ignored by git. */
export const OUT = join(HERE, "out");
export const SHOTS = join(OUT, "shots");
mkdirSync(SHOTS, { recursive: true });

const BROWSERS = [
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
];
export const BROWSER = process.env.DEMO_BROWSER ?? BROWSERS.find((path) => existsSync(path));

/**
 * The demo accounts' passwords, which `seed_demo` prints once. Pass them as JSON:
 *   DEMO_PASSWORDS='{"demo-customer-1@example.com":"...", ...}'
 */
const PASSWORDS = JSON.parse(process.env.DEMO_PASSWORDS ?? "{}");

export async function launch() {
  if (!BROWSER) throw new Error("No Edge or Chrome found. Set DEMO_BROWSER to its path.");
  return chromium.launch({ executablePath: BROWSER, headless: true });
}

export async function phone(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: "light",
    geolocation: { latitude: 12.9352, longitude: 77.6245 },
    permissions: ["geolocation"],
  });
  return context.newPage();
}

export async function desktop(browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1.5,
    colorScheme: "light",
  });
  return context.newPage();
}

export async function shot(page, name, { wait = 1200, full = false } = {}) {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: full });
  console.log("shot", name);
}

/** Click by position, because the app lays invisible touch targets over its text. */
export async function tap(page, locator, { wait = 600 } = {}) {
  const target = locator.first();
  await target.waitFor({ state: "visible", timeout: 20000 });
  await target.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const box = await target.boundingBox();
  if (!box) throw new Error("no box");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(wait);
}

/** Click the first visible text that matches, by position. */
export async function tapText(page, pattern, { wait = 700, nth = 0 } = {}) {
  const source =
    pattern instanceof RegExp
      ? pattern.source
      : `^${pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`;
  const flags = pattern instanceof RegExp ? pattern.flags : "";
  const box = await page.waitForFunction(
    ({ source, flags, nth }) => {
      const re = new RegExp(source, flags);
      const hits = [];
      for (const el of document.querySelectorAll("*")) {
        if (el.children.length !== 0 || !re.test(el.textContent.trim())) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight) {
          hits.push({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
        }
      }
      return hits[nth] ?? null;
    },
    { source, flags, nth },
    { timeout: 20000 },
  );
  const { x, y } = await box.jsonValue();
  await page.mouse.click(x, y);
  await page.waitForTimeout(wait);
}

export async function scroll(page, pixels, x = 195, y = 500) {
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, pixels);
  await page.waitForTimeout(500);
}

export async function signIn(page, base, email) {
  const password = PASSWORDS[email];
  if (!password) throw new Error(`No password for ${email}. Set DEMO_PASSWORDS.`);
  await page.goto(`${base}/login`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[type="email"]', { timeout: 120000 });
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(3500);
}

export async function apiGet(path) {
  const response = await fetch(`http://127.0.0.1:8000/api/v1${path}`);
  return response.json();
}

export async function step(label, fn) {
  try {
    await fn();
  } catch (error) {
    console.log("FAILED", label, String(error.message).split("\n")[0]);
  }
}
