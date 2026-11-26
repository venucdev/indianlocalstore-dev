import { apiGet, launch, phone, scroll, shot, signIn, step, tap, tapText } from "./lib.mjs";

const APP = "http://localhost:8081";
const browser = await launch();
const page = await phone(browser);

await step("sign in screen", async () => {
  await page.goto(`${APP}/login`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[type="email"]', { timeout: 150000 });
  await shot(page, "m01-signin", { wait: 1500 });
});

await signIn(page, APP, "demo-customer-1@example.com");
await step("home", async () => {
  await page.waitForTimeout(2500);
  await shot(page, "m02-home");
});
await step("home shops", async () => {
  await scroll(page, 520);
  await shot(page, "m03-home-shops");
});
await step("categories", async () => {
  await tap(page, page.getByRole("tab", { name: /^Categories/ }));
  await shot(page, "m04-categories", { wait: 1800 });
});
await step("nearby", async () => {
  await tap(page, page.getByRole("tab", { name: /^Nearby/ }));
  await shot(page, "m05-nearby", { wait: 2000 });
});
await step("shop", async () => {
  await page.goto(`${APP}/shops/lakshmi-kirana-stores`, { waitUntil: "domcontentloaded" });
  await shot(page, "m06-shop", { wait: 3500 });
  await scroll(page, 760);
  await shot(page, "m07-shop-products");
});
await step("product", async () => {
  const found = await apiGet("/shops/lakshmi-kirana-stores/products/?q=toor");
  await page.goto(`${APP}/products/${found.results[0].id}`, { waitUntil: "domcontentloaded" });
  await shot(page, "m08-product", { wait: 3500 });
  await tapText(page, /^1 kg/);
  await shot(page, "m09-product-size", { wait: 500 });
  await tapText(page, "Add");
  await shot(page, "m10-product-added", { wait: 900 });
});
await step("cart", async () => {
  await tapText(page, "View cart", { wait: 2500 });
  await shot(page, "m11-cart", { wait: 500 });
});
await step("checkout", async () => {
  await tapText(page, /^Checkout ·/, { wait: 3000 });
  await shot(page, "m12-checkout", { wait: 500 });
  await scroll(page, 900);
  await shot(page, "m13-checkout-summary");
});
await step("order placed", async () => {
  await tapText(page, /^Place order/, { wait: 3500 });
  await shot(page, "m14-order-placed", { wait: 500 });
});
await step("orders list", async () => {
  await page.goto(`${APP}/orders`, { waitUntil: "domcontentloaded" });
  await shot(page, "m15-orders", { wait: 4000 });
});
await step("tracking", async () => {
  await tapText(page, "Out for delivery", { wait: 2800 });
  await shot(page, "m16-tracking", { wait: 500 });
});
await step("notifications", async () => {
  await page.goto(`${APP}/notifications`, { waitUntil: "domcontentloaded" });
  await shot(page, "m17-notifications", { wait: 4000 });
});
await step("profile", async () => {
  await page.goto(`${APP}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);
  await tap(page, page.getByRole("tab", { name: /^Profile/ }));
  await shot(page, "m18-profile", { wait: 1200 });
});

await browser.close();
