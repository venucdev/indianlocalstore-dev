// The shop owner's side: the shop and its switches, products and stock, the day's numbers, earnings,
// the papers on file, and photo uploads.
import type { SellerProduct, SellerVariant } from "@ils/shared";

import { announceRestock } from "./account";
import { categoryBadge, changeStock } from "./catalog";
import {
  asMoney,
  indiaDay,
  money,
  newId,
  paginate,
  refuse,
  requireRole,
  type Handler,
} from "./http";
import { demo, sellerSlug } from "./state";

// --- The shop -----------------------------------------------------------------------------------------

function shopResponse() {
  const shop = demo().shop;
  return { ...shop, is_accepting_orders: shop.status === "active" && shop.is_open };
}

export const getShop: Handler = (req) => {
  requireRole(req, "seller");
  return { body: shopResponse() };
};

export const updateShop: Handler = (req) => {
  requireRole(req, "seller");
  const state = demo();
  const input = req.body as { logo_public_id?: string; banner_public_id?: string };
  for (const [field, url] of [
    ["logo_public_id", "logo_url"],
    ["banner_public_id", "banner_url"],
  ] as const) {
    const id = input[field];
    if (id === undefined) continue;
    state.shop[field] = id;
    state.shop[url] = id ? (state.photos.get(id) ?? null) : null;
  }
  return { body: shopResponse() };
};

export const updateSwitches: Handler = (req) => {
  requireRole(req, "seller");
  const shop = demo().shop;
  const next = {
    ...shop,
    ...pick(req.body, ["is_open", "auto_accept_orders", "offers_delivery", "offers_pickup"]),
  };
  if (!next.offers_delivery && !next.offers_pickup) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      offers_pickup: ["A shop must offer delivery, pickup, or both."],
    });
  }
  Object.assign(shop, next);
  return { body: shopResponse() };
};

function pick(source: Record<string, unknown>, names: string[]) {
  return Object.fromEntries(
    names.filter((n) => typeof source[n] === "boolean").map((n) => [n, source[n]]),
  );
}

// --- Products ---------------------------------------------------------------------------------------------

const slugOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const isLow = (variant: SellerVariant) =>
  variant.is_active && variant.stock_quantity <= variant.low_stock_threshold;

export const listProducts: Handler = (req) => {
  requireRole(req, "seller");
  const text = req.query.q?.trim().toLowerCase() ?? "";
  let products = demo().products.filter((p) => !p.is_archived);
  if (text) products = products.filter((p) => `${p.name} ${p.brand}`.toLowerCase().includes(text));
  if (req.query.low_stock === "true") products = products.filter((p) => p.variants.some(isLow));
  return { body: paginate(products, req.query) };
};

function ownProduct(id: string): SellerProduct {
  const product = demo().products.find((p) => p.id === id && !p.is_archived);
  if (!product) refuse(404, "not_found", "Not found.");
  return product;
}

function newVariant(input: Record<string, unknown>, order: number): SellerVariant {
  const price = Number(input.price);
  const sale =
    input.sale_price === null || input.sale_price === undefined || input.sale_price === ""
      ? null
      : Number(input.sale_price);
  const fields: Record<string, string[]> = {};
  if (!String(input.name ?? "").trim()) fields.name = ["Enter a size or pack."];
  if (!(price > 0)) fields.price = ["Enter a price."];
  if (sale !== null && sale > price)
    fields.sale_price = ["The sale price can't be above the price."];
  if (Object.keys(fields).length > 0) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", fields);
  }
  return {
    id: newId(),
    name: String(input.name).trim(),
    sku: "",
    price: asMoney(price),
    sale_price: sale === null ? null : asMoney(sale),
    stock_quantity: Math.max(Number(input.stock_quantity) || 0, 0),
    low_stock_threshold: Number(input.low_stock_threshold) || 5,
    is_active: true,
    sort_order: order,
  };
}

export const createProduct: Handler = (req) => {
  requireRole(req, "seller");
  const name = String(req.body.name ?? "").trim();
  const variants = Array.isArray(req.body.variants)
    ? (req.body.variants as Record<string, unknown>[])
    : [];
  if (!name) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      name: ["Enter a name."],
    });
  }
  if (variants.length === 0) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      variants: ["Add at least one size."],
    });
  }
  const now = new Date().toISOString();
  const product: SellerProduct = {
    id: newId(),
    slug: slugOf(name),
    name,
    brand: String(req.body.brand ?? "").trim(),
    description: String(req.body.description ?? ""),
    category: String(req.body.category ?? ""),
    is_available: true,
    is_archived: false,
    variants: variants.map((input, index) => newVariant(input, index)),
    images: [],
    created_at: now,
    updated_at: now,
  };
  categoryBadge(product.category); // an unknown category still shows, under its own name
  demo().products.unshift(product);
  return { status: 201, body: product };
};

export const getProduct: Handler = (req) => {
  requireRole(req, "seller");
  return { body: ownProduct(req.params[0]) };
};

export const updateProduct: Handler = (req) => {
  requireRole(req, "seller");
  const product = ownProduct(req.params[0]);
  for (const field of ["name", "brand", "description", "category"] as const) {
    if (typeof req.body[field] === "string") product[field] = (req.body[field] as string).trim();
  }
  if (typeof req.body.is_available === "boolean") product.is_available = req.body.is_available;
  product.updated_at = new Date().toISOString();
  return { body: product };
};

export const removeProduct: Handler = (req) => {
  requireRole(req, "seller");
  ownProduct(req.params[0]).is_archived = true;
  return { status: 204 };
};

export const addImage: Handler = (req) => {
  requireRole(req, "seller");
  const product = ownProduct(req.params[0]);
  if (product.images.length >= 8) {
    refuse(400, "error", "A product can have up to 8 pictures. Remove one first.");
  }
  const publicId = String(req.body.public_id ?? "");
  const existing = product.images.find((image) => image.public_id === publicId);
  if (existing) return { status: 201, body: existing };
  const image = {
    id: newId(),
    public_id: publicId,
    // Shown from wherever the demo kept the photo (a file on the phone, or a browser address).
    url: demo().photos.get(publicId) ?? null,
    position: product.images.length,
  };
  product.images.push(image);
  return { status: 201, body: image };
};

export const removeImage: Handler = (req) => {
  requireRole(req, "seller");
  const product = ownProduct(req.params[0]);
  product.images = product.images.filter((image) => image.id !== req.params[1]);
  product.images.forEach((image, position) => (image.position = position));
  return { status: 204 };
};

export const orderImages: Handler = (req) => {
  requireRole(req, "seller");
  const product = ownProduct(req.params[0]);
  const ids = Array.isArray(req.body.ids) ? (req.body.ids as string[]) : [];
  const byId = new Map(product.images.map((image) => [image.id, image]));
  if (ids.length !== byId.size || ids.some((id) => !byId.has(id))) {
    refuse(400, "validation_error", "Send every picture of this product exactly once.", {
      ids: ["Invalid."],
    });
  }
  product.images = ids.map((id, position) => Object.assign(byId.get(id)!, { position }));
  return { body: product.images };
};

export const addVariant: Handler = (req) => {
  requireRole(req, "seller");
  const product = ownProduct(req.params[0]);
  if (product.variants.length >= 20) {
    refuse(400, "validation_error", "A product can have up to 20 sizes.");
  }
  const variant = newVariant(req.body, product.variants.length);
  product.variants.push(variant);
  return { status: 201, body: variant };
};

function findVariant(id: string): SellerVariant {
  for (const product of demo().products) {
    const variant = product.variants.find((v) => v.id === id);
    if (variant) return variant;
  }
  return refuse(404, "not_found", "Not found.");
}

export const updateVariant: Handler = (req) => {
  requireRole(req, "seller");
  const variant = findVariant(req.params[0]);
  const body = req.body;
  if (typeof body.name === "string" && body.name.trim()) variant.name = body.name.trim();
  if (body.price !== undefined) variant.price = asMoney(Number(body.price));
  if (body.sale_price !== undefined) {
    variant.sale_price =
      body.sale_price === null || body.sale_price === "" ? null : asMoney(Number(body.sale_price));
  }
  if (variant.sale_price !== null && Number(variant.sale_price) > Number(variant.price)) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      sale_price: ["The sale price can't be above the price."],
    });
  }
  if (typeof body.is_active === "boolean") variant.is_active = body.is_active;
  if (body.low_stock_threshold !== undefined)
    variant.low_stock_threshold = Number(body.low_stock_threshold) || 0;
  return { body: variant };
};

export const removeVariant: Handler = (req) => {
  requireRole(req, "seller");
  findVariant(req.params[0]).is_active = false;
  return { status: 204 };
};

export const changeVariantStock: Handler = (req) => {
  requireRole(req, "seller");
  const variant = findVariant(req.params[0]);
  const change = Number(req.body.change);
  if (!Number.isInteger(change) || change === 0) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      change: ["Enter how many to add or remove."],
    });
  }
  if (variant.stock_quantity + change < 0) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      change: ["That would take stock below zero."],
    });
  }
  const { before, after } = changeStock(variant.id, change, change > 0 ? "restock" : "adjustment");
  // A sold-out size that has stock again tells the shoppers who asked to be told.
  announceRestock(variant.id, before, after);
  return { body: variant };
};

// --- The day's numbers -----------------------------------------------------------------------------------------

const NOT_A_SALE = ["cancelled", "rejected", "payment_pending"];

export const dashboard: Handler = (req) => {
  requireRole(req, "seller");
  const state = demo();
  const today = indiaDay(new Date());
  const mine = state.orders.filter((o) => o.shopSlug === sellerSlug());
  const sales = mine.filter(
    (o) => indiaDay(o.createdAt) === today && !NOT_A_SALE.includes(o.status),
  );

  const statusCounts: Record<string, number> = {};
  for (const order of mine.filter((o) => indiaDay(o.createdAt) === today)) {
    statusCounts[order.status] = (statusCounts[order.status] ?? 0) + 1;
  }
  const lowStock = state.products
    .filter((p) => !p.is_archived && p.is_available)
    .flatMap((p) => p.variants.filter(isLow).map((v) => ({ p, v })))
    .sort((a, b) => a.v.stock_quantity - b.v.stock_quantity)
    .slice(0, 10)
    .map(({ p, v }) => ({
      variant_id: v.id,
      product_name: p.name,
      variant_name: v.name,
      stock_quantity: v.stock_quantity,
    }));

  return {
    body: {
      date: today,
      gmv_today: asMoney(sales.reduce((sum, o) => sum + o.total, 0)),
      orders_today: sales.length,
      pending_count: mine.filter((o) => o.status === "pending").length,
      status_counts: statusCounts,
      low_stock: lowStock,
      shop: {
        is_open: state.shop.is_open,
        auto_accept_orders: state.shop.auto_accept_orders,
        status: state.shop.status,
      },
    },
  };
};

const addDays = (day: string, count: number) =>
  new Date(new Date(`${day}T00:00:00Z`).getTime() + count * 86_400_000).toISOString().slice(0, 10);

export const financials: Handler = (req) => {
  requireRole(req, "seller");
  const to = req.query.to || indiaDay(new Date());
  const from = req.query.from || addDays(to, -6);
  const delivered = demo()
    .orders.filter(
      (o) =>
        o.shopSlug === sellerSlug() &&
        o.status === "delivered" &&
        o.deliveredAt !== null &&
        indiaDay(o.deliveredAt) >= from &&
        indiaDay(o.deliveredAt) <= to,
    )
    .sort((a, b) => (b.deliveredAt ?? "").localeCompare(a.deliveredAt ?? ""));

  const days: { date: string; orders: number; gross: number; commission: number }[] = [];
  for (let day = from; day <= to && days.length < 366; day = addDays(day, 1)) {
    const rows = delivered.filter((o) => indiaDay(o.deliveredAt as string) === day);
    days.push({
      date: day,
      orders: rows.length,
      gross: money(rows.reduce((sum, o) => sum + o.total, 0)),
      commission: money(rows.reduce((sum, o) => sum + o.commission, 0)),
    });
  }
  const gross = money(delivered.reduce((sum, o) => sum + o.total, 0));
  const commission = money(delivered.reduce((sum, o) => sum + o.commission, 0));
  return {
    body: {
      from,
      to,
      gross: asMoney(gross),
      commission: asMoney(commission),
      refunds: "0.00",
      net: asMoney(gross - commission),
      order_count: delivered.length,
      days: days.map((d) => ({
        date: d.date,
        orders: d.orders,
        gross: asMoney(d.gross),
        commission: asMoney(d.commission),
        net: asMoney(d.gross - d.commission),
      })),
      orders: delivered.map((o) => ({
        id: o.id,
        number: o.number,
        delivered_at: o.deliveredAt,
        total: asMoney(o.total),
        commission: asMoney(o.commission),
        net: asMoney(o.total - o.commission),
      })),
    },
  };
};

// --- Papers and photos ---------------------------------------------------------------------------------------------

export const getKyc: Handler = (req) => {
  requireRole(req, "seller");
  const { status } = demo().shop;
  return { body: { ...demo().kyc, status } };
};

function onlyWhileUnderReview() {
  const status = demo().shop.status;
  if (status !== "pending_kyc" && status !== "rejected") {
    refuse(409, "kyc_not_allowed", "Documents can't be changed for a shop in this state.");
  }
}

export const addDocument: Handler = (req) => {
  requireRole(req, "seller");
  onlyWhileUnderReview();
  const state = demo();
  const kind = String(req.body.kind) as "id_proof" | "shop_proof" | "other";
  const document = {
    id: newId(),
    kind,
    public_id: String(req.body.public_id ?? ""),
    created_at: new Date().toISOString(),
  };
  state.kyc.documents.push(document);
  state.kyc.missing = state.kyc.required.filter(
    (k) => !state.kyc.documents.some((d) => d.kind === k),
  );
  return { status: 201, body: document };
};

export const removeDocument: Handler = (req) => {
  requireRole(req, "seller");
  onlyWhileUnderReview();
  const state = demo();
  state.kyc.documents = state.kyc.documents.filter((d) => d.id !== req.params[0]);
  state.kyc.missing = state.kyc.required.filter(
    (k) => !state.kyc.documents.some((d) => d.kind === k),
  );
  return { status: 204 };
};

export const resubmit: Handler = (req) => {
  requireRole(req, "seller");
  if (demo().shop.status !== "rejected") {
    refuse(409, "kyc_not_allowed", "Only a rejected shop needs to be sent again.");
  }
  demo().shop.status = "pending_kyc";
  return { body: { ...demo().kyc, status: "pending_kyc" } };
};

export const signUpload: Handler = (req) => {
  requireRole(req, "seller");
  const purposes = ["shop_logo", "shop_banner", "product_image", "kyc_document"];
  const purpose = String(req.body.purpose ?? "");
  if (!purposes.includes(purpose)) {
    refuse(400, "validation_error", "Please correct the highlighted fields.", {
      purpose: ["Not a valid choice."],
    });
  }
  return {
    body: {
      upload_url: "https://demo.invalid/image/upload",
      fields: { folder: `demo/${purpose}`, api_key: "demo", signature: "demo", timestamp: "0" },
      expires_in: 600,
    },
  };
};
