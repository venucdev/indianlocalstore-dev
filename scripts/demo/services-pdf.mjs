// Turns docs/external-services.html into docs/IndianLocalStore-external-services.pdf.
//
//   npm install --no-save playwright-core
//   node scripts/demo/services-pdf.mjs
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { launch } from "./lib.mjs";

const docs = fileURLToPath(new URL("../../docs/", import.meta.url));

const browser = await launch();
const page = await (await browser.newContext()).newPage();
await page.goto(pathToFileURL(join(docs, "external-services.html")).href);
await page.pdf({
  path: join(docs, "IndianLocalStore-external-services.pdf"),
  format: "A4",
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: "<span></span>",
  footerTemplate:
    '<div style="width:100%;font-size:8px;color:#777;text-align:center">IndianLocalStore · outside services · page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
  margin: { top: "16mm", bottom: "18mm", left: "14mm", right: "14mm" },
});
console.log("PDF written to docs/IndianLocalStore-external-services.pdf");
await browser.close();
