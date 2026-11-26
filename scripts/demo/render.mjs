// Turns out/deck.html into out/IndianLocalStore-demo.pdf, and a PNG of each slide for a quick look.
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { OUT, launch } from "./lib.mjs";

const browser = await launch();
const page = await (
  await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
).newPage();
await page.goto(pathToFileURL(join(OUT, "deck.html")).href);
await page.waitForTimeout(2500);

await page.pdf({
  path: join(OUT, "IndianLocalStore-demo.pdf"),
  width: "1280px",
  height: "720px",
  printBackground: true,
});

const slides = await page.$$(".slide");
let number = 1;
for (const slide of slides) {
  await slide.screenshot({ path: join(OUT, `slide-${String(number).padStart(2, "0")}.png`) });
  number += 1;
}
console.log(`PDF written with ${slides.length} slides to ${OUT}`);
await browser.close();
