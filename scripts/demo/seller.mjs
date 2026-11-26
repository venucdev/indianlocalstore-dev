import { apiGet, launch, phone, scroll, shot, signIn, step, tap, tapText } from "./lib.mjs";

const APP = "http://localhost:8081";
const browser = await launch();
const page = await phone(browser);

await signIn(page, APP, "demo-seller-1@example.com");
await step("dashboard", async () => {
  await page.waitForTimeout(3500);
  await shot(page, "s01-dashboard");
  await scroll(page, 620);
  await shot(page, "s02-dashboard-more");
});
await step("orders", async () => {
  await tap(page, page.getByRole("tab", { name: /Orders/ }));
  await shot(page, "s03-orders-new", { wait: 3500 });
});
await step("accept from list", async () => {
  await tapText(page, "Accept order", { wait: 2500 });
  await shot(page, "s04-order-accepted-in-progress", { wait: 500 });
});
await step("in progress tab", async () => {
  await tapText(page, "In progress", { wait: 2500 });
  await shot(page, "s05-orders-in-progress", { wait: 500 });
});
await step("order detail", async () => {
  await tapText(page, /Arjun Nair|Meera Rao/, { wait: 3000 });
  await shot(page, "s06-order-detail", { wait: 500 });
});
await step("products", async () => {
  await page.goto(`${APP}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);
  await tap(page, page.getByRole("tab", { name: /^Products/ }));
  await shot(page, "s07-products", { wait: 3000 });
});
await step("product editor", async () => {
  const found = await apiGet("/shops/lakshmi-kirana-stores/products/?q=toor");
  await page.goto(`${APP}/product/${found.results[0].id}`, { waitUntil: "domcontentloaded" });
  await shot(page, "s08-product-editor", { wait: 4000 });
  await scroll(page, 700);
  await shot(page, "s09-product-stock");
});
await step("earnings", async () => {
  await page.goto(`${APP}/earnings`, { waitUntil: "domcontentloaded" });
  await shot(page, "s10-earnings", { wait: 4500 });
});
await step("notifications", async () => {
  await page.goto(`${APP}/notifications`, { waitUntil: "domcontentloaded" });
  await shot(page, "s11-notifications", { wait: 4000 });
});

await browser.close();
