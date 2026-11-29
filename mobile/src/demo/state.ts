// Everything the demo "server" remembers while the app is open: the cart, orders, chats, the
// shop's products and so on. It starts from the snapshot of the real demo data (snapshot.json,
// made by `manage.py export_demo_snapshot`) plus a few orders and messages so no screen is empty.
// Closing the app forgets all changes, which suits a demo.
import type {
  Address,
  ApiDeal,
  ApiProductCard,
  ApiProductDetail,
  ApiShopDetail,
  ApiShopSummary,
  Category,
  KycOverview,
  OrderStatus,
  SellerProduct,
  SellerShop,
} from "@ils/shared";

import { asMoney, indiaDay, money, newId, type Role } from "./http";
import rawSnapshot from "./snapshot.json";

interface Account {
  user: {
    id: string;
    email: string;
    phone: string | null;
    full_name: string;
    role: string;
    is_verified: boolean;
    notification_preferences: Record<string, boolean>;
  };
  addresses: Address[];
}

export interface Snapshot {
  categories: Category[];
  shops: ApiShopSummary[];
  deals: ApiDeal[];
  shopDetails: Record<string, ApiShopDetail>;
  shopProducts: Record<string, ApiProductCard[]>;
  productDetails: Record<string, ApiProductDetail>;
  customer: Account;
  seller: Account & { shop: SellerShop; kyc: KycOverview; products: SellerProduct[] };
}

export const snapshot = rawSnapshot as unknown as Snapshot;

/** A deep copy, so changing the working data never changes the snapshot it came from. */
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export interface OrderLine {
  variantId: string;
  productName: string;
  variantName: string;
  unitPrice: number;
  quantity: number;
}

/** A shopper's request for money back, and what the demo "admin" decided. */
export interface RefundRecord {
  status: "open" | "approved" | "declined";
  reason: string;
  amount: number | null;
  note: string;
  at: string;
}

export interface DemoCoupon {
  id: string;
  code: string;
  kind: "percent" | "flat";
  value: number;
  maxDiscount: number | null;
  minOrder: number;
  usageLimit: number | null;
  perCustomerLimit: number;
  isActive: boolean;
}

export interface DemoReview {
  id: string;
  orderId: string | null;
  orderNumber: string;
  shopSlug: string;
  /** "Asha K.": a review never shows a whole name. */
  reviewer: string;
  rating: number;
  comment: string;
  reply: string;
  repliedAt: string | null;
  createdAt: string;
}

export type StockLogReason =
  "sale" | "restock" | "adjustment" | "order_cancelled" | "order_rejected" | "payment_expired";

export interface StockLogRecord {
  id: string;
  variantId: string;
  productName: string;
  variantName: string;
  change: number;
  after: number;
  reason: StockLogReason;
  orderId: string | null;
  note: string;
  at: string;
}

export interface PayoutRecord {
  id: string;
  amount: number;
  paidOn: string;
  reference: string;
  note: string;
}

export interface OrderRecord {
  id: string;
  number: string;
  /** The demo shopper's own orders, or those placed by some other customer of the shop. */
  by: "demo" | "other";
  customerName: string;
  customerPhone: string;
  shopSlug: string;
  status: OrderStatus;
  fulfillment: "delivery" | "pickup";
  paymentMethod: "cod" | "online";
  paymentStatus: "unpaid" | "paid" | "partially_refunded" | "refunded";
  /** The pretend Razorpay order an online order waits on until it is paid. */
  razorpayOrderId: string | null;
  lines: OrderLine[];
  subtotal: number;
  /** What a coupon took off the items. */
  discount: number;
  couponCode: string;
  deliveryFee: number;
  total: number;
  commission: number;
  refunds: RefundRecord[];
  address: Record<string, string> | null;
  note: string;
  reason: string;
  timeline: { status: OrderStatus; at: string; note: string }[];
  createdAt: string;
  deliveredAt: string | null;
}

export interface ChatMessage {
  id: string;
  body: string;
  at: string;
  from: "customer" | "shop";
}

export interface Conversation {
  id: string;
  shopSlug: string;
  messages: ChatMessage[];
  customerReadAt: string | null;
  shopReadAt: string | null;
}

export interface Notice {
  id: string;
  kind: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  read: boolean;
  created_at: string;
}

export interface CartLine {
  id: string;
  variantId: string;
  quantity: number;
}

export interface DemoState {
  cart: CartLine[];
  orders: OrderRecord[];
  addresses: Address[];
  wishlist: string[];
  conversations: Conversation[];
  notices: Record<Role, Notice[]>;
  shop: SellerShop;
  products: SellerProduct[];
  kyc: KycOverview;
  /** Stock for the other shops' sizes, which the snapshot doesn't carry. */
  otherStock: Map<string, number>;
  /** Photos "uploaded" in the demo, by the id the app was given. */
  photos: Map<string, string>;
  /** Orders already created for an idempotency key, so a retried checkout makes one order. */
  checkoutKeys: Map<string, string>;
  orderCounter: number;
  coupons: DemoCoupon[];
  reviews: DemoReview[];
  stockLog: StockLogRecord[];
  /** Sold-out sizes the shopper asked to hear about. */
  stockAlerts: string[];
  payouts: PayoutRecord[];
}

/** How long the fake server pretends to take, so loading states are seen. Tests set it to 0. */
export const demoSettings = { latencyMs: 120 };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const NUMBER_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function newOrderNumber(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += NUMBER_ALPHABET[Math.floor(Math.random() * NUMBER_ALPHABET.length)];
  }
  return `ILS-${code}`;
}

let current: DemoState | null = null;

export function demo(): DemoState {
  current ??= createState(new Date());
  return current;
}

/** Back to the starting data. The app does this on launch; tests do it before each test. */
export function resetDemo(now: Date = new Date()): DemoState {
  current = createState(now);
  return current;
}

export const sellerSlug = () => snapshot.seller.shop.slug;
export const shopBySlug = (slug: string) => snapshot.shopDetails[slug];
export const shopById = (id: string) =>
  Object.values(snapshot.shopDetails).find((shop) => shop.id === id);

// --- Starting data --------------------------------------------------------------------------------

function createState(now: Date): DemoState {
  const at = (msAgo: number) => new Date(now.getTime() - msAgo).toISOString();

  const state: DemoState = {
    cart: [],
    orders: [],
    addresses: copy(snapshot.customer.addresses),
    wishlist: [],
    conversations: [],
    notices: { customer: [], seller: [] },
    shop: copy(snapshot.seller.shop),
    // The snapshot was taken before products had pictures, so make sure each has a (empty) list.
    products: copy(snapshot.seller.products).map((product) => ({
      ...product,
      images: product.images ?? [],
    })),
    kyc: copy(snapshot.seller.kyc),
    otherStock: new Map(),
    photos: new Map(),
    checkoutKeys: new Map(),
    orderCounter: 0,
    coupons: [],
    reviews: [],
    stockLog: [],
    stockAlerts: [],
    payouts: [],
  };

  // This shop was approved, so its papers are on file.
  state.kyc = {
    ...state.kyc,
    missing: [],
    documents: (["id_proof", "shop_proof"] as const).map((kind) => ({
      id: newId(),
      kind,
      public_id: `demo/kyc/${kind}`,
      created_at: at(30 * DAY),
    })),
  };

  seedOrders(state, at);
  seedChats(state, at);
  seedNotices(state, at);
  seedExtras(state, at);
  return state;
}

/** A finished order made of the shop's first products, so earnings and history have something in them. */
function seedOrders(state: DemoState, at: (msAgo: number) => string) {
  const own = snapshot.seller.products.filter((p) => p.variants.some((v) => v.is_active));
  const firstShop = shopBySlug(sellerSlug());
  const home = snapshot.customer.addresses[0];
  const placed = new Map<string, number>();

  function make(spec: {
    by: OrderRecord["by"];
    who: string;
    phone: string;
    shop: string;
    status: OrderStatus;
    fulfillment: "delivery" | "pickup";
    picks: [number, number][]; // [product index, quantity]
    agoMs: number;
    note?: string;
    /** Paid through the (pretend) online payment, not in cash. */
    online?: boolean;
  }) {
    const shop = shopBySlug(spec.shop);
    const pool =
      spec.shop === sellerSlug()
        ? own
        : (snapshot.shopProducts[spec.shop] ?? []).map((card) => ({
            name: card.name,
            variants: [
              {
                id: card.default_variant.id,
                name: card.default_variant.name,
                price: card.default_variant.price,
                sale_price: card.default_variant.sale_price,
              },
            ],
          }));
    const lines: OrderLine[] = spec.picks.map(([index, quantity]) => {
      const product = pool[index % pool.length];
      const variant = product.variants[0];
      return {
        variantId: variant.id,
        productName: product.name,
        variantName: variant.name,
        unitPrice: Number(variant.sale_price ?? variant.price),
        quantity,
      };
    });
    const subtotal = money(lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0));
    const deliveryFee =
      spec.fulfillment === "pickup" ||
      (shop.free_delivery_above && subtotal >= Number(shop.free_delivery_above))
        ? 0
        : Number(shop.delivery_fee);
    const created = at(spec.agoMs);
    const timeline: OrderRecord["timeline"] = [{ status: "pending", at: created, note: "" }];
    const path: OrderStatus[] =
      spec.status === "pending"
        ? []
        : spec.fulfillment === "delivery"
          ? ["accepted", "preparing", "out_for_delivery", "delivered"]
          : ["accepted", "preparing", "ready_for_pickup", "delivered"];
    for (const [i, status] of path.entries()) {
      timeline.push({
        status,
        at: new Date(new Date(created).getTime() + (i + 1) * 12 * MINUTE).toISOString(),
        note: "",
      });
      if (status === spec.status) break;
    }
    const sequence = (placed.get(spec.shop) ?? 0) + 1;
    placed.set(spec.shop, sequence);
    state.orders.push({
      id: newId(),
      number: newOrderNumber(),
      by: spec.by,
      customerName: spec.who,
      customerPhone: spec.phone,
      shopSlug: spec.shop,
      status: spec.status,
      fulfillment: spec.fulfillment,
      paymentMethod: spec.online ? "online" : "cod",
      paymentStatus: spec.online ? "paid" : "unpaid",
      razorpayOrderId: null,
      lines,
      subtotal,
      discount: 0,
      couponCode: "",
      deliveryFee,
      total: money(subtotal + deliveryFee),
      commission: money(subtotal * 0.05),
      refunds: [],
      address:
        spec.fulfillment === "delivery"
          ? { ...Object.fromEntries(Object.entries(home).map(([k, v]) => [k, String(v ?? "")])) }
          : null,
      note: spec.note ?? "",
      reason: "",
      timeline,
      createdAt: created,
      deliveredAt: spec.status === "delivered" ? timeline[timeline.length - 1].at : null,
    });
  }

  const me = snapshot.customer.user;
  // Delivered over the past week, so the earnings chart has bars.
  [
    [6, 3],
    [5, 2],
    [4, 4],
    [3, 1],
    [2, 3],
    [1, 2],
  ].forEach(([days, size], n) =>
    make({
      by: n % 2 === 0 ? "demo" : "other",
      who: n % 2 === 0 ? me.full_name : "Ravi Kumar",
      phone: n % 2 === 0 ? (me.phone ?? "") : "+919876500077",
      shop: firstShop.slug,
      status: "delivered",
      fulfillment: n % 3 === 0 ? "pickup" : "delivery",
      picks: [
        [n, size],
        [n + 3, 1],
      ],
      agoMs: days * DAY + 3 * HOUR,
      // Every other order was paid online, so the payouts screen has money in it.
      online: n % 2 === 1,
    }),
  );
  // On its way to the shopper now.
  make({
    by: "demo",
    who: me.full_name,
    phone: me.phone ?? "",
    shop: firstShop.slug,
    status: "out_for_delivery",
    fulfillment: "delivery",
    picks: [
      [8, 2],
      [9, 1],
    ],
    agoMs: 40 * MINUTE,
    note: "Please ring the bell twice.",
  });
  // Waiting for the shop owner to accept, so the seller's Orders tab opens with something to do.
  make({
    by: "other",
    who: "Ravi Kumar",
    phone: "+919876500077",
    shop: firstShop.slug,
    status: "pending",
    fulfillment: "delivery",
    picks: [
      [12, 2],
      [13, 1],
      [14, 1],
    ],
    agoMs: 4 * MINUTE,
  });
  // A finished order at another shop, for the shopper's history.
  make({
    by: "demo",
    who: me.full_name,
    phone: me.phone ?? "",
    shop: "fresh-basket",
    status: "delivered",
    fulfillment: "pickup",
    picks: [
      [1, 2],
      [4, 1],
    ],
    agoMs: 3 * DAY,
    // Paid online and delivered a few days ago: the shopper can review it and ask for a refund.
    online: true,
  });
}

function seedChats(state: DemoState, at: (msAgo: number) => string) {
  const first = shopBySlug(sellerSlug());
  state.conversations.push({
    id: newId(),
    shopSlug: first.slug,
    customerReadAt: at(25 * HOUR),
    shopReadAt: at(25 * HOUR),
    messages: [
      { id: newId(), body: "Do you have fresh curry leaves?", at: at(26 * HOUR), from: "customer" },
      {
        id: newId(),
        body: "Yes, fresh stock came in this morning.",
        at: at(25.5 * HOUR),
        from: "shop",
      },
      {
        id: newId(),
        body: "Great, please keep two bunches aside.",
        at: at(20 * MINUTE),
        from: "customer",
      },
    ],
  });
  // A shop that has written back and not been answered yet.
  state.conversations.push({
    id: newId(),
    shopSlug: "fresh-basket",
    customerReadAt: at(2 * DAY),
    shopReadAt: at(2 * DAY),
    messages: [
      { id: newId(), body: "Are the mangoes ripe?", at: at(3 * HOUR), from: "customer" },
      {
        id: newId(),
        body: "Yes, Alphonso mangoes just arrived!",
        at: at(2.5 * HOUR),
        from: "shop",
      },
    ],
  });
}

function seedNotices(state: DemoState, at: (msAgo: number) => string) {
  const waiting = state.orders.find((o) => o.status === "pending");
  const onItsWay = state.orders.find((o) => o.status === "out_for_delivery");
  if (waiting) {
    state.notices.seller.push({
      id: newId(),
      kind: "order_placed",
      title: `New order ${waiting.number}`,
      body: `${waiting.lines.reduce((n, l) => n + l.quantity, 0)} items · ₹${asMoney(waiting.total)} from ${waiting.customerName}. Tap to accept.`,
      data: { order_id: waiting.id, status: waiting.status, route: `/seller/orders/${waiting.id}` },
      read: false,
      created_at: at(4 * MINUTE),
    });
  }
  if (onItsWay) {
    state.notices.customer.push({
      id: newId(),
      kind: "order_status",
      title: "Your order is on its way",
      body: `Order ${onItsWay.number} from ${shopBySlug(onItsWay.shopSlug).name} is out for delivery.`,
      data: { order_id: onItsWay.id, status: "out_for_delivery", route: `/orders/${onItsWay.id}` },
      read: false,
      created_at: at(10 * MINUTE),
    });
  }
  state.notices.customer.push({
    id: newId(),
    kind: "chat_message",
    title: "Fresh Basket",
    body: "Yes, Alphonso mangoes just arrived!",
    data: {
      conversation_id: state.conversations[1].id,
      route: `/chats/${state.conversations[1].id}`,
    },
    read: false,
    created_at: at(2.5 * HOUR),
  });
  state.notices.seller.push({
    id: newId(),
    kind: "chat_message",
    title: snapshot.customer.user.full_name,
    body: "Great, please keep two bunches aside.",
    data: {
      conversation_id: state.conversations[0].id,
      route: `/seller/chats/${state.conversations[0].id}`,
    },
    read: false,
    created_at: at(20 * MINUTE),
  });
}

/** "Asha Kumar" becomes "Asha K.", as the real server shows reviewers. */
export function publicName(fullName: string): string {
  const parts = fullName.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A customer";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

/** Coupons, reviews, stock history, payouts and one sold-out size to be told about. */
function seedExtras(state: DemoState, at: (msAgo: number) => string) {
  state.coupons.push(
    {
      id: newId(),
      code: "WELCOME10",
      kind: "percent",
      value: 10,
      maxDiscount: 50,
      minOrder: 200,
      usageLimit: null,
      perCustomerLimit: 1,
      isActive: true,
    },
    {
      id: newId(),
      code: "FLAT30",
      kind: "flat",
      value: 30,
      maxDiscount: null,
      minOrder: 150,
      usageLimit: 100,
      perCustomerLimit: 3,
      isActive: true,
    },
  );

  // Reviews on the shop owner's delivered orders (the first order by the demo shopper is left
  // unreviewed, so a shopper can try leaving one on a shop that isn't their own).
  const comments: [number, string, string][] = [
    [5, "Fresh vegetables and quick delivery. Will order again.", ""],
    [
      4,
      "Good quality, but the packing could be better.",
      "Thank you! We will pack more carefully.",
    ],
    [5, "Everything was exactly as described.", ""],
  ];
  state.orders
    .filter((o) => o.shopSlug === sellerSlug() && o.status === "delivered" && o.by === "other")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, comments.length)
    .forEach((order, index) => {
      const [rating, comment, reply] = comments[index];
      const given = order.deliveredAt ?? order.createdAt;
      state.reviews.push({
        id: newId(),
        orderId: order.id,
        orderNumber: order.number,
        shopSlug: order.shopSlug,
        reviewer: publicName(order.customerName),
        rating,
        comment,
        reply,
        repliedAt: reply ? new Date(new Date(given).getTime() + 3 * HOUR).toISOString() : null,
        createdAt: new Date(new Date(given).getTime() + HOUR).toISOString(),
      });
    });

  // A couple of reviews at a few other shops, so their pages and ratings show something.
  const others: [string, number, string][] = [
    ["Meena S.", 5, "Lovely staff and good prices."],
    ["Arjun P.", 4, "Reliable. Delivery took a little longer than promised."],
  ];
  snapshot.shops
    .filter((shop) => shop.slug !== sellerSlug())
    .slice(0, 4)
    .forEach((shop, shopIndex) => {
      others.forEach(([reviewer, rating, comment], index) => {
        state.reviews.push({
          id: newId(),
          orderId: null,
          orderNumber: `ILS-D${shopIndex}${index}0${index}`,
          shopSlug: shop.slug,
          reviewer,
          rating,
          comment,
          reply: "",
          repliedAt: null,
          createdAt: at((shopIndex * 2 + index + 2) * DAY),
        });
      });
    });

  state.payouts.push({
    id: newId(),
    amount: 500,
    paidOn: at(3 * DAY).slice(0, 10),
    reference: "UTR-DEMO-2041",
    note: "Weekly transfer",
  });

  // One size is sold out, so "Tell me when it's back" can be tried.
  const soldOrdered = new Set(state.orders.flatMap((o) => o.lines.map((l) => l.variantId)));
  for (const product of [...state.products].reverse()) {
    const variant = product.variants.find((v) => v.is_active && !soldOrdered.has(v.id));
    if (variant && product.is_available && !product.is_archived) {
      variant.stock_quantity = 0;
      break;
    }
  }

  // Stock history: every sale in the seeded orders, then back to the opening count.
  const names = new Map<string, { product: string; variant: string; stock: number }>();
  for (const product of state.products) {
    for (const v of product.variants) {
      names.set(v.id, { product: product.name, variant: v.name, stock: v.stock_quantity });
    }
  }
  const sales = state.orders
    .filter((o) => o.shopSlug === sellerSlug())
    .flatMap((order) =>
      order.lines.filter((line) => names.has(line.variantId)).map((line) => ({ order, line })),
    )
    .sort((a, b) => b.order.createdAt.localeCompare(a.order.createdAt)); // newest first
  const running = new Map<string, number>();
  for (const { order, line } of sales) {
    const info = names.get(line.variantId)!;
    const after = running.get(line.variantId) ?? info.stock;
    state.stockLog.push({
      id: newId(),
      variantId: line.variantId,
      productName: info.product,
      variantName: info.variant,
      change: -line.quantity,
      after,
      reason: "sale",
      orderId: order.id,
      note: "",
      at: order.createdAt,
    });
    running.set(line.variantId, after + line.quantity);
  }
  for (const [variantId, opening] of running) {
    const info = names.get(variantId)!;
    state.stockLog.push({
      id: newId(),
      variantId,
      productName: info.product,
      variantName: info.variant,
      change: opening,
      after: opening,
      reason: "restock",
      orderId: null,
      note: "Weekly stock",
      at: at(9 * DAY),
    });
  }
  state.stockLog.sort((a, b) => b.at.localeCompare(a.at));
}

export { indiaDay };
