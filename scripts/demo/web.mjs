import { apiGet, desktop, launch, shot, signIn, step } from "./lib.mjs";

const WEB = "http://localhost:5173";
const browser = await launch();

// ---- Shopper on the website ----
const shopper = await desktop(browser);
await step("web home", async () => {
  await shopper.goto(`${WEB}/`, { waitUntil: "domcontentloaded" });
  await shot(shopper, "w01-home", { wait: 4500 });
});
await signIn(shopper, WEB, "demo-customer-2@example.com");
await step("web home signed in", async () => {
  await shopper.goto(`${WEB}/`, { waitUntil: "domcontentloaded" });
  await shot(shopper, "w02-home-signed-in", { wait: 4000 });
});
await step("web shop", async () => {
  await shopper.goto(`${WEB}/shops/lakshmi-kirana-stores`, { waitUntil: "domcontentloaded" });
  await shot(shopper, "w03-shop", { wait: 4000 });
});
await step("web product", async () => {
  const found = await apiGet("/shops/lakshmi-kirana-stores/products/?q=cow");
  await shopper.goto(`${WEB}/products/${found.results[0].id}`, { waitUntil: "domcontentloaded" });
  await shot(shopper, "w04-product", { wait: 3500 });
});
await step("web add and cart", async () => {
  await shopper.getByRole("button", { name: /Add/ }).first().click();
  await shopper.waitForTimeout(1500);
  await shopper.goto(`${WEB}/cart`, { waitUntil: "domcontentloaded" });
  await shot(shopper, "w05-cart", { wait: 3500 });
});
await step("web checkout", async () => {
  await shopper.goto(`${WEB}/checkout/lakshmi-kirana-stores`, { waitUntil: "domcontentloaded" });
  await shot(shopper, "w06-checkout", { wait: 4000 });
});
await step("web orders", async () => {
  await shopper.goto(`${WEB}/orders`, { waitUntil: "domcontentloaded" });
  await shot(shopper, "w07-orders", { wait: 4000 });
});
await step("web notifications", async () => {
  await shopper.goto(`${WEB}/`, { waitUntil: "domcontentloaded" });
  await shopper.waitForTimeout(3500);
  await shopper.getByRole("button", { name: /^Notifications/ }).click();
  await shot(shopper, "w08-notifications", { wait: 1500 });
});

// ---- Shop owner on the website ----
const seller = await desktop(browser);
await signIn(seller, WEB, "demo-seller-1@example.com");
const owner = [
  ["/seller", "w09-seller-dashboard"],
  ["/seller/orders", "w10-seller-orders"],
  ["/seller/products", "w11-seller-products"],
  ["/seller/financials", "w12-seller-financials"],
];
for (const [path, name] of owner) {
  await step(name, async () => {
    await seller.goto(`${WEB}${path}`, { waitUntil: "domcontentloaded" });
    await shot(seller, name, { wait: 4500 });
  });
}
await step("seller order", async () => {
  await seller.goto(`${WEB}/seller/orders`, { waitUntil: "domcontentloaded" });
  await seller.waitForTimeout(3500);
  await seller.locator("a.shop-order__link").first().click();
  await shot(seller, "w13-seller-order", { wait: 3500 });
});

await browser.close();
