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
  lines: OrderLine[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  commission: number;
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
      lines,
      subtotal,
      deliveryFee,
      total: money(subtotal + deliveryFee),
      commission: money(subtotal * 0.05),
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

export { indiaDay };
