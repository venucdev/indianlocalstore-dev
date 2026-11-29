import { demoFetch } from "./server";
import { demo, demoSettings, resetDemo, sellerSlug, shopBySlug, snapshot } from "./state";

type Role = "customer" | "seller" | null;

interface Answer {
  status: number;
  body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

async function call(
  method: string,
  path: string,
  body?: unknown,
  role: Role = "customer",
  headers = {},
): Promise<Answer> {
  const response = await demoFetch(`http://localhost:8000/api/v1${path}`, {
    method,
    headers: { ...(role ? { Authorization: `Bearer demo-access:${role}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

const get = (path: string, role: Role = "customer") => call("GET", path, undefined, role);

const OWN = () => shopBySlug(sellerSlug());
const ownProducts = () => demo().products.filter((p) => !p.is_archived);

/** A size from the seller's shop that is on sale for a fixed, known price. */
function aVariant(minStock = 10) {
  for (const product of ownProducts()) {
    const variant = product.variants.find((v) => v.is_active && v.stock_quantity >= minStock);
    if (variant) return { product, variant };
  }
  throw new Error("no suitable size in the demo shop");
}

async function addToCart(variantId: string, quantity = 1) {
  return call("POST", "/cart/items/", { variant_id: variantId, quantity });
}

async function placeOrder(overrides: Record<string, unknown> = {}, headers = {}) {
  return call(
    "POST",
    "/orders/checkout/",
    { shop_id: OWN().id, fulfillment_type: "pickup", payment_method: "cod", ...overrides },
    "customer",
    headers,
  );
}

/** Enough in the cart to clear the shop's minimum order. */
async function fillCart(quantity = 3) {
  const { variant } = aVariant(quantity);
  await addToCart(variant.id, quantity);
  return variant;
}

beforeEach(() => {
  demoSettings.latencyMs = 0;
  jest.useFakeTimers();
  resetDemo();
});

afterEach(() => {
  jest.useRealTimers();
});

describe("signing in", () => {
  it("signs in as the demo shopper and the demo shop owner", async () => {
    const shopper = await call("POST", "/auth/demo/", { role: "customer" }, null);
    const owner = await call("POST", "/auth/demo/", { role: "seller" }, null);

    expect(shopper.body.user.role).toBe("customer");
    expect(owner.body.user.role).toBe("seller");
    expect(shopper.body.access).toBeTruthy();
    expect(shopper.body.refresh).toBeTruthy();
  });

  it("renews a session from its refresh token", async () => {
    const { body } = await call("POST", "/auth/demo/", { role: "seller" }, null);

    const renewed = await call("POST", "/auth/refresh/", { refresh: body.refresh }, null);

    expect(renewed.status).toBe(200);
    expect((await get("/me/", "seller")).body.role).toBe("seller");
  });

  it("refuses a refresh token it didn't make", async () => {
    const answer = await call("POST", "/auth/refresh/", { refresh: "nonsense" }, null);

    expect(answer.status).toBe(401);
    expect(answer.body.error.code).toBe("token_not_valid");
  });

  it("only offers the two demo roles", async () => {
    expect((await call("POST", "/auth/demo/", { role: "admin" }, null)).status).toBe(400);
  });

  it("explains that passwords and sign-up are not part of the offline demo", async () => {
    const answer = await call("POST", "/auth/login/", { email: "a@b.in", password: "x" }, null);

    expect(answer.status).toBe(400);
    expect(answer.body.error.message).toMatch(/offline demo/);
  });

  it("asks visitors to sign in, and keeps each role to its own side", async () => {
    expect((await get("/cart/", null)).status).toBe(401);
    expect((await get("/seller/dashboard/", "customer")).status).toBe(403);
    expect((await get("/cart/", "seller")).status).toBe(403);
  });
});

describe("browsing", () => {
  it("lists the six demo shops, closest first", async () => {
    const { body } = await get("/shops/nearby/?radius_km=10", null);

    expect(body).toHaveLength(6);
    const distances = body.map((shop: { distance_km: number }) => shop.distance_km);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
  });

  it("narrows by distance and by category", async () => {
    const near = (await get("/shops/nearby/?radius_km=1", null)).body;
    const wide = (await get("/shops/nearby/?radius_km=10", null)).body;
    expect(near.length).toBeLessThan(wide.length);

    const pharmacy = wide.find(
      (s: { primary_category: { slug: string } }) => s.primary_category.slug === "pharmacy",
    );
    const filtered = (await get("/shops/nearby/?radius_km=10&category=pharmacy", null)).body;
    expect(filtered.map((s: { slug: string }) => s.slug)).toEqual([pharmacy.slug]);
  });

  it("shows a shop, its products and a product page", async () => {
    const slug = sellerSlug();
    const shop = await get(`/shops/${slug}/`, null);
    const products = await get(`/shops/${slug}/products/`, null);
    const first = products.body.results[0];
    const page = await get(`/products/${first.id}/`, null);

    expect(shop.body.slug).toBe(slug);
    expect(products.body.count).toBeGreaterThan(5);
    expect(page.body.shop.slug).toBe(slug);
    expect(page.body.variants.length).toBeGreaterThan(0);
  });

  it("answers 404 for a shop or product that doesn't exist", async () => {
    expect((await get("/shops/nope/", null)).status).toBe(404);
    expect((await get("/products/00000000-0000-4000-8000-000000000000/", null)).status).toBe(404);
  });

  it("searches a shop's products by name", async () => {
    const name = ownProducts()[0].name;

    const { body } = await get(
      `/shops/${sellerSlug()}/products/?q=${encodeURIComponent(name.split(" ")[0])}`,
      null,
    );

    expect(body.results.map((p: { name: string }) => p.name)).toContain(name);
  });

  it("finds products across shops, grouped by shop and closest first", async () => {
    const { body } = await get("/search/?q=oil&radius_km=10", null);

    expect(body.length).toBeGreaterThan(0);
    expect(body[0].products.length).toBeGreaterThan(0);
    const distances = body.map((g: { distance_km: number }) => g.distance_km);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
  });

  it("returns nothing for a search that is too short", async () => {
    expect((await get("/search/?q=a", null)).body).toEqual([]);
  });

  it("lists deals, the category tree and known PIN codes", async () => {
    expect((await get("/deals/nearby/?radius_km=10", null)).body.length).toBeGreaterThan(0);
    expect((await get("/categories/", null)).body.length).toBeGreaterThan(3);
    expect((await get("/locations/pincodes/560095/", null)).body.offices.length).toBeGreaterThan(0);
    expect((await get("/locations/pincodes/999999/", null)).status).toBe(404);
  });

  it("lets the area picker browse state, district and area", async () => {
    expect((await get("/locations/states/", null)).body).toEqual(["Karnataka"]);
    expect((await get("/locations/districts/?state=Karnataka", null)).body).toContain(
      "Bengaluru Urban",
    );
    const offices = (await get("/locations/offices/?state=Karnataka&district=x", null)).body;
    expect(offices).toContainEqual({ office_name: "Koramangala VI Block S.O", pincode: "560095" });
  });
});

describe("the cart", () => {
  it("adds, changes and removes lines, with totals", async () => {
    const { variant } = aVariant();

    const added = await addToCart(variant.id, 2);
    const group = added.body.groups[0];
    expect(group.items[0].quantity).toBe(2);
    expect(Number(group.subtotal)).toBeCloseTo(Number(group.items[0].unit_price) * 2);
    expect(added.body.item_count).toBe(2);

    const lineId = group.items[0].id;
    expect((await call("PATCH", `/cart/items/${lineId}/`, { quantity: 5 })).body.item_count).toBe(
      5,
    );
    expect((await call("PATCH", `/cart/items/${lineId}/`, { quantity: 0 })).body.groups).toEqual(
      [],
    );
  });

  it("adds to an existing line rather than making a second one", async () => {
    const { variant } = aVariant();
    await addToCart(variant.id, 1);

    const again = await addToCart(variant.id, 2);

    expect(again.body.groups[0].items).toHaveLength(1);
    expect(again.body.item_count).toBe(3);
  });

  it("refuses a size that doesn't exist", async () => {
    const answer = await addToCart("00000000-0000-4000-8000-000000000000");

    expect(answer.status).toBe(409);
    expect(answer.body.error.code).toBe("variant_unavailable");
  });

  it("flags a line when there is less stock than was asked for", async () => {
    const { variant } = aVariant();
    const added = await addToCart(variant.id, 4);
    const sizeInStock = ownProducts()
      .flatMap((p) => p.variants)
      .find((v) => v.id === variant.id)!;
    sizeInStock.stock_quantity = 2;

    const cart = (await get("/cart/")).body;

    expect(cart.groups[0].items[0].problem).toBe("out_of_stock");
    expect(cart.groups[0].items[0].max_quantity).toBe(2);
    expect(added.status).toBe(201);
  });

  it("says when the minimum order isn't reached", async () => {
    const cheapest = ownProducts()
      .flatMap((p) => p.variants)
      .filter((v) => v.is_active)
      .sort((a, b) => Number(a.price) - Number(b.price))[0];

    const cart = (await addToCart(cheapest.id, 1)).body;

    expect(cart.groups[0].meets_minimum).toBe(
      Number(cart.groups[0].subtotal) >= Number(OWN().min_order_amount),
    );
  });

  it("clears one shop's part of the cart", async () => {
    const { variant } = aVariant();
    await addToCart(variant.id);

    expect((await call("DELETE", `/cart/shops/${OWN().id}/`)).status).toBe(204);
    expect((await get("/cart/")).body.groups).toEqual([]);
  });
});

describe("checkout", () => {
  it("places a pickup order: the cart empties, stock drops and the shop is told", async () => {
    const variant = await fillCart(3);
    const before = ownProducts()
      .flatMap((p) => p.variants)
      .find((v) => v.id === variant.id)!.stock_quantity;

    const answer = await placeOrder({ note: "Ring twice" });

    expect(answer.status).toBe(201);
    expect(answer.body.order.status).toBe("pending");
    expect(answer.body.order.customer_note).toBe("Ring twice");
    expect(answer.body.payment).toBeNull();
    expect((await get("/cart/")).body.groups).toEqual([]);
    expect(
      ownProducts()
        .flatMap((p) => p.variants)
        .find((v) => v.id === variant.id)!.stock_quantity,
    ).toBe(before - 3);
    const feed = (await get("/me/notifications/", "seller")).body;
    expect(feed.results[0].title).toBe(`New order ${answer.body.order.number}`);
  });

  it("needs an address for delivery, and refuses one out of range", async () => {
    await fillCart();
    const noAddress = await placeOrder({ fulfillment_type: "delivery" });
    expect(noAddress.status).toBe(400);
    expect(noAddress.body.error.fields.address_id).toBeTruthy();

    const home = demo().addresses[0];
    home.latitude = "13.2";
    home.longitude = "77.9";
    const far = await placeOrder({ fulfillment_type: "delivery", address_id: home.id });
    expect(far.status).toBe(400);
    expect(far.body.error.message).toMatch(/delivers within/);
  });

  it("delivers to a saved address near the shop", async () => {
    await fillCart();

    const answer = await placeOrder({
      fulfillment_type: "delivery",
      address_id: demo().addresses[0].id,
    });

    expect(answer.status).toBe(201);
    expect(answer.body.order.delivery_address.pincode).toBe("560095");
  });

  it("refuses an empty cart and a closed shop", async () => {
    expect((await placeOrder()).body.error.code).toBe("cart_empty");

    await fillCart();
    await call("PATCH", "/seller/shop/status/", { is_open: false }, "seller");
    expect((await placeOrder()).body.error.code).toBe("shop_closed");
  });

  it("refuses an order below the shop's minimum", async () => {
    const cheapest = ownProducts()
      .flatMap((p) => p.variants)
      .filter((v) => v.is_active && v.stock_quantity > 0)
      .sort((a, b) => Number(a.price) - Number(b.price))[0];
    await addToCart(cheapest.id, 1);
    OWN().min_order_amount = "100000.00";

    const answer = await placeOrder();

    expect(answer.body.error.code).toBe("minimum_not_met");
    OWN().min_order_amount = "100.00";
  });

  it("makes one order however many times a retry is sent", async () => {
    await fillCart();
    const key = "7d6f2c10-aaaa-4bbb-8ccc-123456789abc";

    const first = await placeOrder({}, { "Idempotency-Key": key });
    const second = await placeOrder({}, { "Idempotency-Key": key });

    expect(second.body.order.id).toBe(first.body.order.id);
    expect(
      demo().orders.filter((o) => o.by === "demo" && o.id === first.body.order.id),
    ).toHaveLength(1);
  });

  it("accepts the order at once when the shop is set to auto-accept", async () => {
    await call("PATCH", "/seller/shop/status/", { auto_accept_orders: true }, "seller");
    await fillCart();

    const answer = await placeOrder();

    expect(answer.body.order.status).toBe("accepted");
  });
});

describe("the shopper's orders", () => {
  it("starts with an order on its way and a finished one", async () => {
    const active = (await get("/orders/?status=active")).body;
    const past = (await get("/orders/?status=past")).body;

    expect(active.results.map((o: { status: string }) => o.status)).toContain("out_for_delivery");
    expect(past.results.length).toBeGreaterThan(0);
    expect(active.results[0].timeline.length).toBeGreaterThan(1);
  });

  it("cancels an order the shop hasn't accepted, giving the stock back", async () => {
    const variant = await fillCart(3);
    const find = () =>
      ownProducts()
        .flatMap((p) => p.variants)
        .find((v) => v.id === variant.id)!;
    const before = find().stock_quantity;
    const { body } = await placeOrder();

    const cancelled = await call("POST", `/orders/${body.order.id}/cancel/`);

    expect(cancelled.body.status).toBe("cancelled");
    expect(find().stock_quantity).toBe(before);
    const feed = (await get("/me/notifications/", "seller")).body.results[0];
    expect(feed.title).toBe(`Order ${body.order.number} was cancelled`);
  });

  it("can't cancel once the shop has accepted", async () => {
    await fillCart();
    const { body } = await placeOrder();
    await call(
      "POST",
      `/seller/orders/${body.order.id}/transition/`,
      { to_status: "accepted" },
      "seller",
    );

    const answer = await call("POST", `/orders/${body.order.id}/cancel/`);

    expect(answer.status).toBe(409);
    expect(answer.body.error.code).toBe("invalid_transition");
  });

  it("doesn't show one customer's order to another, or to a stranger", async () => {
    const theirs = demo().orders.find((o) => o.by === "other")!;

    expect((await get(`/orders/${theirs.id}/`)).status).toBe(404);
    expect((await get(`/orders/${theirs.id}/`, null)).status).toBe(401);
  });

  it("follows an order at another shop through to delivery by itself", async () => {
    const other = Object.keys(snapshot.shopDetails).find((slug) => slug !== sellerSlug())!;
    const detail = shopBySlug(other);
    const card = snapshot.shopProducts[other][0];
    await call("POST", "/cart/items/", { variant_id: card.default_variant.id, quantity: 4 });
    detail.min_order_amount = "0.00";

    const { body } = await call("POST", "/orders/checkout/", {
      shop_id: detail.id,
      fulfillment_type: "pickup",
      payment_method: "cod",
    });
    expect(body.order.status).toBe("pending");

    jest.advanceTimersByTime(60_000);

    const done = (await get(`/orders/${body.order.id}/`)).body;
    expect(done.status).toBe("delivered");
    expect(done.timeline.map((t: { status: string }) => t.status)).toEqual([
      "pending",
      "accepted",
      "preparing",
      "ready_for_pickup",
      "delivered",
    ]);
    const titles = (await get("/me/notifications/")).body.results.map(
      (n: { title: string }) => n.title,
    );
    expect(titles).toContain("Picked up. Enjoy!");
  });
});

describe("the shop owner's orders", () => {
  it("opens with an order waiting and a badge-worthy count", async () => {
    const waiting = (await get("/seller/orders/?status=pending", "seller")).body;

    expect(waiting.count).toBe(1);
    expect(waiting.results[0].actions).toEqual(["accepted", "rejected"]);
    expect(waiting.results[0].customer.name).toBe("Ravi Kumar");
  });

  it("takes an order from pending to delivered, one allowed step at a time", async () => {
    const order = (await get("/seller/orders/?status=pending", "seller")).body.results[0];
    const move = (to: string, reason = "") =>
      call("POST", `/seller/orders/${order.id}/transition/`, { to_status: to, reason }, "seller");

    expect((await move("preparing")).status).toBe(409); // can't skip a step
    for (const step of ["accepted", "preparing", "out_for_delivery", "delivered"]) {
      expect((await move(step)).body.status).toBe(step);
    }

    const done = await get(`/seller/orders/${order.id}/`, "seller");
    expect(done.body.is_finished).toBe(true);
    expect(done.body.actions).toEqual([]);
  });

  it("asks for a reason before turning an order away, and gives the stock back", async () => {
    const order = (await get("/seller/orders/?status=pending", "seller")).body.results[0];
    const first = demo().orders.find((o) => o.id === order.id)!.lines[0];
    const size = () =>
      ownProducts()
        .flatMap((p) => p.variants)
        .find((v) => v.id === first.variantId)!;
    const before = size().stock_quantity;

    const noReason = await call(
      "POST",
      `/seller/orders/${order.id}/transition/`,
      { to_status: "rejected" },
      "seller",
    );
    expect(noReason.status).toBe(400);
    expect(noReason.body.error.code).toBe("reason_required");

    await call(
      "POST",
      `/seller/orders/${order.id}/transition/`,
      { to_status: "rejected", reason: "Out of stock" },
      "seller",
    );
    expect(size().stock_quantity).toBe(before + first.quantity);
  });

  it("tells the shopper about each step of their own order", async () => {
    await fillCart();
    const { body } = await placeOrder();
    await call(
      "POST",
      `/seller/orders/${body.order.id}/transition/`,
      { to_status: "accepted" },
      "seller",
    );

    const feed = (await get("/me/notifications/")).body;

    expect(feed.results[0].title).toMatch(/accepted your order/);
    expect(feed.results[0].data.order_id).toBe(body.order.id);
  });

  it("counts delivered orders as earned, day by day", async () => {
    const { body } = await get("/seller/financials/", "seller");

    expect(body.order_count).toBeGreaterThan(3);
    expect(body.days).toHaveLength(7);
    expect(Number(body.net)).toBeCloseTo(Number(body.gross) - Number(body.commission));
    expect(body.refunds).toBe("0.00");
  });

  it("shows today's sales, the waiting count and what is running low", async () => {
    const { body } = await get("/seller/dashboard/", "seller");

    expect(body.pending_count).toBe(1);
    expect(body.orders_today).toBeGreaterThanOrEqual(2);
    expect(Number(body.gmv_today)).toBeGreaterThan(0);
    expect(body.shop.status).toBe("active");
    expect(Array.isArray(body.low_stock)).toBe(true);
  });
});

describe("the shop owner's products", () => {
  it("lists them, filters by name and by low stock", async () => {
    const all = (await get("/seller/products/?page_size=100", "seller")).body;
    expect(all.count).toBe(25);

    const found = (
      await get(`/seller/products/?q=${encodeURIComponent(all.results[0].name)}`, "seller")
    ).body;
    expect(found.results.map((p: { id: string }) => p.id)).toContain(all.results[0].id);

    const variant = all.results[1].variants[0];
    await call(
      "POST",
      `/seller/variants/${variant.id}/stock/`,
      { change: -variant.stock_quantity, reason: "adjustment" },
      "seller",
    );
    const low = (await get("/seller/products/?low_stock=true", "seller")).body;
    expect(low.results.map((p: { id: string }) => p.id)).toContain(all.results[1].id);
  });

  it("adds and removes stock, and never lets it go below zero", async () => {
    const { variant } = aVariant();

    const more = await call(
      "POST",
      `/seller/variants/${variant.id}/stock/`,
      { change: 5, reason: "restock" },
      "seller",
    );
    expect(more.body.stock_quantity).toBe(variant.stock_quantity);

    const tooMuch = await call(
      "POST",
      `/seller/variants/${variant.id}/stock/`,
      { change: -100000, reason: "adjustment" },
      "seller",
    );
    expect(tooMuch.status).toBe(400);
    expect(tooMuch.body.error.fields.change).toBeTruthy();
  });

  it("shows a new product, and a new price, to shoppers straight away", async () => {
    const created = await call(
      "POST",
      "/seller/products/",
      {
        name: "Demo Chikki",
        brand: "Homemade",
        description: "",
        category: "snacks-and-munchies",
        variants: [{ name: "200 g", price: "60.00", sale_price: "50.00", stock_quantity: 12 }],
      },
      "seller",
    );
    expect(created.status).toBe(201);

    const shelf = (await get(`/shops/${sellerSlug()}/products/?q=chikki`, null)).body;
    expect(shelf.results[0].name).toBe("Demo Chikki");
    expect(shelf.results[0].price_from).toBe("50.00");
    expect(shelf.results[0].max_discount_percent).toBe(17);

    await call("PATCH", `/seller/products/${created.body.id}/`, { is_available: false }, "seller");
    expect((await get(`/shops/${sellerSlug()}/products/?q=chikki`, null)).body.count).toBe(0);
  });

  it("refuses a product with no name or no sizes", async () => {
    const answer = await call("POST", "/seller/products/", { name: " ", variants: [] }, "seller");

    expect(answer.status).toBe(400);
    expect(answer.body.error.fields.name).toBeTruthy();
  });

  it("stops selling a size, and removes a product from the list", async () => {
    const product = ownProducts().find((p) => p.variants.filter((v) => v.is_active).length > 1)!;
    const variant = product.variants[0];
    await call("DELETE", `/seller/variants/${variant.id}/`, undefined, "seller");
    const card = (await get(`/products/${product.id}/`, null)).body;
    expect(card.variants.map((v: { id: string }) => v.id)).not.toContain(variant.id);

    await call("DELETE", `/seller/products/${product.id}/`, undefined, "seller");
    expect((await get(`/seller/products/${product.id}/`, "seller")).status).toBe(404);
  });
});

describe("the shop owner's shop", () => {
  it("flips the day's switches, and keeps at least one way to sell", async () => {
    const closed = await call("PATCH", "/seller/shop/status/", { is_open: false }, "seller");
    expect(closed.body.is_accepting_orders).toBe(false);
    expect(
      (await get("/shops/nearby/?radius_km=10", null)).body.find(
        (s: { slug: string }) => s.slug === sellerSlug(),
      ).is_accepting_orders,
    ).toBe(false);

    const neither = await call(
      "PATCH",
      "/seller/shop/status/",
      { offers_delivery: false, offers_pickup: false },
      "seller",
    );
    expect(neither.status).toBe(400);
  });

  it("accepts a photo and shows it as the shop's logo to shoppers", async () => {
    const ticket = await call("POST", "/media/sign/", { purpose: "shop_logo" }, "seller");
    // The phone's FormData keeps a file as { uri, name, type } and hands its parts back like this.
    const form = {
      getParts: () => [
        { fieldName: "folder", string: ticket.body.fields.folder },
        { fieldName: "file", uri: "file:///photos/logo.png", name: "logo.png", type: "image/png" },
      ],
    } as unknown as FormData;

    const uploaded = await (
      await demoFetch(ticket.body.upload_url, { method: "POST", body: form })
    ).json();
    const saved = await call(
      "PATCH",
      "/seller/shop/",
      { logo_public_id: uploaded.public_id },
      "seller",
    );

    expect(saved.body.logo_url).toBe("file:///photos/logo.png");
    const listing = (await get("/shops/nearby/?radius_km=10", null)).body.find(
      (s: { slug: string }) => s.slug === sellerSlug(),
    );
    expect(listing.logo).toBe("file:///photos/logo.png");

    const removed = await call("PATCH", "/seller/shop/", { logo_public_id: "" }, "seller");
    expect(removed.body.logo_url).toBeNull();
  });

  it("shows a photo chosen in the browser build from a temporary address", async () => {
    const makeAddress = jest.fn(() => "blob:demo-photo");
    const realCreate = URL.createObjectURL;
    URL.createObjectURL = makeAddress;
    try {
      const form = new FormData();
      form.append("folder", "demo/shop_banner");
      form.append("file", new Blob(["x"], { type: "image/png" }), "banner.png");

      const uploaded = await (
        await demoFetch("https://demo.invalid/image/upload", { method: "POST", body: form })
      ).json();
      const saved = await call(
        "PATCH",
        "/seller/shop/",
        { banner_public_id: uploaded.public_id },
        "seller",
      );

      expect(uploaded.public_id).toMatch(/^demo\/shop_banner\//);
      expect(saved.body.banner_url).toBe("blob:demo-photo");
    } finally {
      URL.createObjectURL = realCreate;
    }
  });

  it("is live, with its papers on file, so they can't be changed", async () => {
    const kyc = (await get("/seller/kyc/", "seller")).body;

    expect(kyc.status).toBe("active");
    expect(kyc.missing).toEqual([]);
    expect(kyc.documents).toHaveLength(2);
    const added = await call(
      "POST",
      "/seller/kyc/documents/",
      { kind: "other", public_id: "x" },
      "seller",
    );
    expect(added.status).toBe(409);
  });
});

describe("chat", () => {
  it("opens with a thread each side can see, and the right unread counts", async () => {
    const shopper = (await get("/chats/")).body;
    const owner = (await get("/chats/", "seller")).body;

    expect(shopper).toHaveLength(2);
    expect(owner).toHaveLength(1);
    expect(owner[0].with_name).toBe(snapshot.customer.user.full_name);
    expect(owner[0].unread_count).toBe(1);
    expect(
      shopper.find((t: { shop_slug: string }) => t.shop_slug === "fresh-basket").unread_count,
    ).toBe(1);
    expect((await get("/chats/unread/", "seller")).body.unread_count).toBe(1);
  });

  it("reading a thread clears its unread count", async () => {
    const thread = (await get("/chats/", "seller")).body[0];

    expect((await call("POST", `/chats/${thread.id}/read/`, undefined, "seller")).status).toBe(204);

    expect((await get("/chats/unread/", "seller")).body.unread_count).toBe(0);
  });

  it("starts a thread with a shop, and returns to the same one", async () => {
    const shop = shopBySlug("sri-sai-medicals");
    const first = await call("POST", "/chats/open/", { shop_id: shop.id });
    const again = await call("POST", "/chats/open/", { shop_id: shop.id });

    expect(first.body.with_name).toBe(shop.name);
    expect(again.body.id).toBe(first.body.id);
    expect((await get("/chats/")).body.map((t: { id: string }) => t.id)).not.toContain(
      first.body.id,
    ); // empty threads stay out of the inbox
  });

  it("sends and shows messages, tells the shop, and the shop replies by itself", async () => {
    const thread = (await get("/chats/")).body.find(
      (t: { shop_slug: string }) => t.shop_slug === sellerSlug(),
    );

    const sent = await call("POST", `/chats/${thread.id}/messages/`, {
      body: "  Is the ghee fresh?  ",
    });
    expect(sent.status).toBe(201);
    expect(sent.body.body).toBe("Is the ghee fresh?");
    expect(sent.body.mine).toBe(true);

    expect((await get("/me/notifications/", "seller")).body.results[0].title).toBe(
      snapshot.customer.user.full_name,
    );

    jest.advanceTimersByTime(3500);
    const messages = (await get(`/chats/${thread.id}/messages/`)).body;
    expect(messages[messages.length - 1].mine).toBe(false);
    expect(messages.some((m: { body: string }) => m.body === "Is the ghee fresh?")).toBe(true);
  });

  it("lets the shop owner reply from their side", async () => {
    const thread = (await get("/chats/", "seller")).body[0];

    await call(
      "POST",
      `/chats/${thread.id}/messages/`,
      { body: "Yes, two bunches are ready." },
      "seller",
    );

    const mine = (await get(`/chats/${thread.id}/messages/`, "seller")).body;
    expect(mine[mine.length - 1]).toMatchObject({
      body: "Yes, two bunches are ready.",
      mine: true,
    });
    expect((await get("/me/notifications/")).body.results[0].title).toBe(OWN().name);
  });

  it("refuses blank and over-long messages", async () => {
    const thread = (await get("/chats/")).body[0];

    expect(
      (await call("POST", `/chats/${thread.id}/messages/`, { body: "   " })).body.error.code,
    ).toBe("empty_message");
    expect(
      (await call("POST", `/chats/${thread.id}/messages/`, { body: "x".repeat(1001) })).body.error
        .code,
    ).toBe("message_too_long");
  });

  it("hides a thread from anyone who isn't in it", async () => {
    const fresh = (await get("/chats/")).body.find(
      (t: { shop_slug: string }) => t.shop_slug === "fresh-basket",
    );

    expect((await get(`/chats/${fresh.id}/messages/`, "seller")).status).toBe(404);
  });
});

describe("addresses and the wishlist", () => {
  const address = {
    label: "work",
    recipient_name: "Meera",
    phone: "+919876500001",
    line1: "Office 4",
    line2: "",
    landmark: "",
    locality: "Koramangala",
    city: "Bengaluru",
    district: "Bengaluru Urban",
    state: "Karnataka",
    pincode: "560034",
    latitude: "12.93",
    longitude: "77.62",
  };

  it("keeps exactly one default as addresses come and go", async () => {
    const added = await call("POST", "/me/addresses/", address);
    expect(added.body.is_default).toBe(false);

    await call("POST", `/me/addresses/${added.body.id}/make-default/`);
    const list = (await get("/me/addresses/")).body;
    expect(
      list.filter((a: { is_default: boolean }) => a.is_default).map((a: { id: string }) => a.id),
    ).toEqual([added.body.id]);

    await call("DELETE", `/me/addresses/${added.body.id}/`);
    expect(
      (await get("/me/addresses/")).body.filter((a: { is_default: boolean }) => a.is_default),
    ).toHaveLength(1);
  });

  it("refuses an address with a bad PIN code", async () => {
    const answer = await call("POST", "/me/addresses/", { ...address, pincode: "12" });

    expect(answer.status).toBe(400);
    expect(answer.body.error.fields.pincode).toBeTruthy();
  });

  it("saves and removes wishlist items, ignoring repeats", async () => {
    const product = ownProducts()[0];

    await call("POST", "/me/wishlist/", { product_id: product.id });
    await call("POST", "/me/wishlist/", { product_id: product.id });
    expect((await get("/me/wishlist/")).body.map((p: { id: string }) => p.id)).toEqual([
      product.id,
    ]);

    await call("DELETE", `/me/wishlist/${product.id}/`);
    expect((await get("/me/wishlist/")).body).toEqual([]);
  });
});

describe("notifications", () => {
  it("lists the feed with an unread count, and marks things read", async () => {
    const feed = (await get("/me/notifications/?page_size=50")).body;
    expect(feed.unread_count).toBe(2);

    const one = await call("POST", "/me/notifications/mark-read/", { ids: [feed.results[0].id] });
    expect(one.body.updated).toBe(1);
    const all = await call("POST", "/me/notifications/mark-read/", { all: true });
    expect(all.body.updated).toBe(1);
    expect((await get("/me/notifications/")).body.unread_count).toBe(0);
  });
});

describe("product pictures", () => {
  /** "Uploads" a picture the way the app does, and returns the id the demo gave it. */
  async function upload(name: string) {
    const form = {
      getParts: () => [
        { fieldName: "folder", string: "demo/product_image" },
        {
          fieldName: "file",
          uri: `file:///photos/${name}.jpg`,
          name: `${name}.jpg`,
          type: "image/jpeg",
        },
      ],
    } as unknown as FormData;
    return (
      await (
        await demoFetch("https://demo.invalid/image/upload", { method: "POST", body: form })
      ).json()
    ).public_id as string;
  }

  const attach = async (productId: string, name: string) =>
    call(
      "POST",
      `/seller/products/${productId}/images/`,
      { public_id: await upload(name) },
      "seller",
    );

  it("shows a product's pictures to shoppers, the first one on the card", async () => {
    const product = ownProducts()[0];
    await attach(product.id, "front");
    await attach(product.id, "back");

    const card = (
      await get(`/shops/${sellerSlug()}/products/?q=${encodeURIComponent(product.name)}`, null)
    ).body.results.find((c: { id: string }) => c.id === product.id);
    const page = (await get(`/products/${product.id}/`, null)).body;

    expect(card.image).toBe("file:///photos/front.jpg");
    expect(page.images).toEqual(["file:///photos/front.jpg", "file:///photos/back.jpg"]);
  });

  it("lets the owner choose which picture leads, and remove one", async () => {
    const product = ownProducts()[0];
    const first = (await attach(product.id, "one")).body;
    const second = (await attach(product.id, "two")).body;

    const ordered = await call(
      "POST",
      `/seller/products/${product.id}/images/order/`,
      { ids: [second.id, first.id] },
      "seller",
    );
    expect(ordered.body.map((i: { id: string }) => i.id)).toEqual([second.id, first.id]);
    expect((await get(`/products/${product.id}/`, null)).body.images[0]).toBe(
      "file:///photos/two.jpg",
    );

    await call(
      "DELETE",
      `/seller/products/${product.id}/images/${second.id}/`,
      undefined,
      "seller",
    );
    const left = (await get(`/seller/products/${product.id}/`, "seller")).body.images;
    expect(left).toHaveLength(1);
    expect(left[0].position).toBe(0);
  });

  it("refuses a ninth picture and an incomplete order", async () => {
    const product = ownProducts()[0];
    for (let n = 0; n < 8; n++) await attach(product.id, `p${n}`);

    expect((await attach(product.id, "extra")).status).toBe(400);
    expect(
      (await call("POST", `/seller/products/${product.id}/images/order/`, { ids: ["x"] }, "seller"))
        .status,
    ).toBe(400);
  });

  it("starts with no pictures, so cards keep their category icon", async () => {
    const card = (await get(`/shops/${sellerSlug()}/products/`, null)).body.results[0];

    expect(card.image).toBeNull();
  });
});

describe("unknown requests", () => {
  it("answers 404 in the server's error shape", async () => {
    const answer = await get("/nothing/here/", null);

    expect(answer.status).toBe(404);
    expect(answer.body.error.code).toBe("not_found");
  });
});

describe("paying online with the pretend payment sheet", () => {
  it("holds the order until it is paid, then hands it to the shop", async () => {
    const variant = await fillCart(3);
    const placed = await placeOrder({ payment_method: "online" });

    expect(placed.status).toBe(201);
    expect(placed.body.order.status).toBe("payment_pending");
    expect(placed.body.order.payment_method).toBe("online");
    expect(placed.body.payment.provider).toBe("razorpay");
    expect(placed.body.payment.key_id).toBe("demo");
    expect(placed.body.payment.amount).toBe(
      Math.round(Number(placed.body.order.total_amount) * 100),
    );
    // The shop hasn't been told, and the order isn't in its list yet.
    const waiting = (await get("/seller/orders/?status=pending", "seller")).body.results;
    expect(waiting.some((o: { id: string }) => o.id === placed.body.order.id)).toBe(false);
    expect(variant).toBeTruthy();

    const paid = await call("POST", "/payments/verify/", {
      razorpay_order_id: placed.body.payment.razorpay_order_id,
      razorpay_payment_id: "pay_demo_1",
      razorpay_signature: "demo_signature_ok",
    });
    expect(paid.status).toBe(200);
    expect(paid.body.payment_status).toBe("paid");

    const order = (await get(`/orders/${placed.body.order.id}/`)).body;
    expect(order.status).toBe("pending");
    expect(order.payment_status).toBe("paid");
    const feed = (await get("/me/notifications/", "seller")).body;
    expect(feed.results[0].title).toBe(`New order ${order.number}`);
  });

  it("refuses a payment with the wrong signature and lets the shopper try again", async () => {
    await fillCart();
    const placed = await placeOrder({ payment_method: "online" });

    const bad = await call("POST", "/payments/verify/", {
      razorpay_order_id: placed.body.payment.razorpay_order_id,
      razorpay_payment_id: "pay_demo_1",
      razorpay_signature: "nope",
    });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe("payment_check_failed");

    const again = await call("POST", `/orders/${placed.body.order.id}/payment/`);
    expect(again.status).toBe(200);
    expect(again.body.razorpay_order_id).toBe(placed.body.payment.razorpay_order_id);
  });

  it("returns the stock when an unpaid order is cancelled", async () => {
    const variant = await fillCart(3);
    const placed = await placeOrder({ payment_method: "online" });
    const stockNow = () =>
      ownProducts()
        .flatMap((p) => p.variants)
        .find((v) => v.id === variant.id)!.stock_quantity;
    const held = stockNow();

    const cancelled = await call("POST", `/orders/${placed.body.order.id}/cancel/`);

    expect(cancelled.body.status).toBe("cancelled");
    expect(stockNow()).toBe(held + 3);
    expect((await call("POST", `/orders/${placed.body.order.id}/payment/`)).status).toBe(409);
  });
});

describe("coupons", () => {
  it("lists the shop's coupons, lets it add one and switch it off", async () => {
    const list = (await get("/seller/coupons/", "seller")).body;
    expect(list.map((c: { code: string }) => c.code)).toEqual(
      expect.arrayContaining(["WELCOME10", "FLAT30"]),
    );

    const made = await call(
      "POST",
      "/seller/coupons/",
      { code: "diwali20", kind: "percent", value: "20", min_order_amount: "100" },
      "seller",
    );
    expect(made.status).toBe(201);
    expect(made.body.code).toBe("DIWALI20");

    const duplicate = await call(
      "POST",
      "/seller/coupons/",
      { code: "DIWALI20", kind: "flat", value: "10" },
      "seller",
    );
    expect(duplicate.status).toBe(400);
    expect(duplicate.body.error.fields.code[0]).toMatch(/already have/);

    const off = await call(
      "PATCH",
      `/seller/coupons/${made.body.id}/`,
      { is_active: false },
      "seller",
    );
    expect(off.body.is_active).toBe(false);
  });

  it("takes the discount off the items and the shop's commission follows", async () => {
    await fillCart(3);
    const preview = await call("POST", "/coupons/preview/", {
      shop_id: OWN().id,
      code: "flat30",
    });
    expect(preview.body.discount).toBe("30.00");

    const placed = await placeOrder({ coupon_code: "FLAT30" });
    expect(placed.body.order.coupon_code).toBe("FLAT30");
    expect(placed.body.order.discount_amount).toBe("30.00");
    const subtotal = Number(placed.body.order.subtotal);
    expect(Number(placed.body.order.total_amount)).toBeCloseTo(subtotal - 30, 2);
  });

  it("explains why a code can't be used", async () => {
    await fillCart(1);
    const unknown = await call("POST", "/coupons/preview/", { shop_id: OWN().id, code: "NOPE" });
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.message).toMatch(/isn't valid at this shop/);

    // A coupon with no minimum, one use per shopper.
    await call("POST", "/seller/coupons/", { code: "ONCE5", kind: "flat", value: "5" }, "seller");
    await fillCart(3);
    const first = await placeOrder({ coupon_code: "ONCE5" });
    expect(first.status).toBe(201);
    await fillCart(3);
    const second = await call("POST", "/coupons/preview/", {
      shop_id: OWN().id,
      code: "ONCE5",
    });
    expect(second.body.error.message).toMatch(/already used/);
  });
});

describe("reviews", () => {
  async function deliveredOrder() {
    return (await get("/orders/?status=past")).body.results.find(
      (o: { status: string; review: unknown }) => o.status === "delivered" && o.review === null,
    );
  }

  it("lets the shopper review a delivered order once, and the shop answer it once", async () => {
    const order = await deliveredOrder();
    expect(order).toBeTruthy();

    const bad = await call("POST", `/orders/${order.id}/review/`, { rating: 9 });
    expect(bad.status).toBe(400);

    const review = await call("POST", `/orders/${order.id}/review/`, {
      rating: 5,
      comment: "Great",
    });
    expect(review.status).toBe(201);
    expect(review.body.reviewer).toMatch(/^\w+ \w\.$/);
    expect((await call("POST", `/orders/${order.id}/review/`, { rating: 4 })).status).toBe(409);
    expect((await get(`/orders/${order.id}/`)).body.review.rating).toBe(5);

    const shops = (await get(`/shops/${order.shop.slug}/reviews/`, null)).body;
    expect(shops.results[0].comment).toBe("Great");

    const seen = (await get("/seller/reviews/", "seller")).body.results;
    const target = seen.find((r: { reply: string }) => r.reply === "");
    if (target) {
      const reply = await call(
        "POST",
        `/seller/reviews/${target.id}/reply/`,
        { reply: "Thanks!" },
        "seller",
      );
      expect(reply.body.reply).toBe("Thanks!");
      expect(
        (await call("POST", `/seller/reviews/${target.id}/reply/`, { reply: "Again" }, "seller"))
          .status,
      ).toBe(409);
    }
  });

  it("moves a shop's rating when a review is added", async () => {
    const order = await deliveredOrder();
    const slug = order.shop.slug;
    const before = (await get(`/shops/${slug}/`, null)).body.rating_count;
    await call("POST", `/orders/${order.id}/review/`, { rating: 3 });
    expect((await get(`/shops/${slug}/`, null)).body.rating_count).toBe(before + 1);
  });
});

describe("refund requests", () => {
  it("lets the shopper ask for money back on a paid delivered order, then approves it", async () => {
    const order = (await get("/orders/?status=past")).body.results.find(
      (o: { refund: { can_request: boolean } }) => o.refund.can_request,
    );
    expect(order).toBeTruthy();

    const short = await call("POST", `/orders/${order.id}/refund-request/`, { reason: "no" });
    expect(short.status).toBe(400);

    const sent = await call("POST", `/orders/${order.id}/refund-request/`, {
      reason: "Item was damaged",
    });
    expect(sent.status).toBe(201);
    expect((await get(`/orders/${order.id}/`)).body.refund.request.status).toBe("open");
    expect(
      (await call("POST", `/orders/${order.id}/refund-request/`, { reason: "Item was damaged" }))
        .body.error.message,
    ).toMatch(/already have a request/);

    jest.advanceTimersByTime(9000);
    const after = (await get(`/orders/${order.id}/`)).body;
    expect(after.refund.request.status).toBe("approved");
    expect(after.payment_status).toBe("refunded");
    const feed = (await get("/me/notifications/")).body;
    expect(feed.results[0].title).toBe("Your refund has started");
  });

  it("explains that cash orders can't be refunded here", async () => {
    const cash = (await get("/orders/?status=past")).body.results.find(
      (o: { payment_method: string }) => o.payment_method === "cod",
    );
    if (!cash) return;
    const answer = await call("POST", `/orders/${cash.id}/refund-request/`, {
      reason: "Not happy",
    });
    expect(answer.status).toBe(400);
    expect(answer.body.error.message).toMatch(/Cash orders/);
  });
});

describe("payouts and stock history", () => {
  it("adds up what the shop is owed from online orders, cash commission and payouts", async () => {
    const ledger = (await get("/seller/payouts/", "seller")).body;
    expect(Number(ledger.earned_online)).toBeGreaterThan(0);
    expect(ledger.payouts).toHaveLength(1);
    const sum =
      Number(ledger.earned_online) -
      Number(ledger.refunded) -
      Number(ledger.commission_owed_on_cash) -
      Number(ledger.paid_out);
    expect(Number(ledger.balance)).toBeCloseTo(sum, 2);
  });

  it("logs sales, restocks and returns, newest first, and can filter by reason", async () => {
    const all = (await get("/seller/inventory-logs/", "seller")).body;
    expect(all.count).toBeGreaterThan(0);
    const reasons = new Set(all.results.map((r: { reason: string }) => r.reason));
    expect(reasons.has("sale")).toBe(true);

    const { variant } = aVariant(5);
    await call("POST", `/seller/variants/${variant.id}/stock/`, { change: 7 }, "seller");
    const latest = (await get("/seller/inventory-logs/?reason=restock", "seller")).body.results[0];
    expect(latest.variant).toBe(variant.id);
    expect(latest.change).toBe(7);

    const sales = (await get("/seller/inventory-logs/?reason=sale", "seller")).body.results;
    expect(sales.every((r: { reason: string }) => r.reason === "sale")).toBe(true);
  });
});

describe("telling me when it's back in stock", () => {
  function soldOut() {
    for (const product of ownProducts()) {
      const variant = product.variants.find((v) => v.is_active && v.stock_quantity === 0);
      if (variant) return variant;
    }
    throw new Error("the demo should have one sold-out size");
  }

  it("keeps the request and sends one notice when the shop restocks", async () => {
    const variant = soldOut();
    expect((await call("POST", "/me/stock-alerts/", { variant_id: variant.id })).status).toBe(201);
    expect((await get("/me/stock-alerts/")).body.variant_ids).toEqual([variant.id]);

    await call("POST", `/seller/variants/${variant.id}/stock/`, { change: 5 }, "seller");

    const feed = (await get("/me/notifications/")).body.results;
    expect(feed[0].kind).toBe("back_in_stock");
    expect((await get("/me/stock-alerts/")).body.variant_ids).toEqual([]);
  });

  it("refuses to wait for something that is in stock, and can cancel a request", async () => {
    const { variant } = aVariant(5);
    const refused = await call("POST", "/me/stock-alerts/", { variant_id: variant.id });
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe("still_in_stock");

    const gone = soldOut();
    await call("POST", "/me/stock-alerts/", { variant_id: gone.id });
    expect((await call("DELETE", `/me/stock-alerts/${gone.id}/`)).status).toBe(204);
    expect((await get("/me/stock-alerts/")).body.variant_ids).toEqual([]);
  });
});

describe("deleting the account", () => {
  it("accepts a password from the shopper and refuses the shop owner", async () => {
    const empty = await call("DELETE", "/me/", { password: "" });
    expect(empty.status).toBe(400);

    const done = await call("DELETE", "/me/", { password: "anything" });
    expect(done.status).toBe(204);

    const owner = await call("DELETE", "/me/", { password: "anything" }, "seller");
    expect(owner.status).toBe(403);
    expect(owner.body.error.code).toBe("account_needs_support");
  });
});
