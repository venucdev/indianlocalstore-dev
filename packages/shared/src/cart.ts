import { toneForKey, type Tone } from "./tone";

// TODO(T-0.8): replace the API shapes with types generated from the backend's OpenAPI schema.

export type LineProblem = "unavailable" | "out_of_stock";

export interface ApiCartLine {
  id: string;
  variant_id: string;
  product_id: string;
  product_name: string;
  variant_name: string;
  unit_price: string;
  quantity: number;
  line_total: string;
  max_quantity: number;
  problem: LineProblem | null;
}

export interface ApiCartGroup {
  shop: {
    id: string;
    slug: string;
    name: string;
    offers_delivery: boolean;
    offers_pickup: boolean;
    min_order_amount: string;
  };
  is_accepting_orders: boolean;
  items: ApiCartLine[];
  subtotal: string;
  delivery_fee: string;
  meets_minimum: boolean;
  warnings: { variant_id: string | null; problem: string }[];
}

export interface ApiCart {
  groups: ApiCartGroup[];
  item_count: number;
}

export interface CartLine {
  id: string;
  variantId: string;
  productId: string;
  productName: string;
  variantName: string;
  price: number;
  quantity: number;
  lineTotal: number;
  /** The most that can be ordered at once, from stock and the per-order limit. */
  maxQuantity: number;
  problem: LineProblem | null;
}

export interface CartShop {
  id: string;
  slug: string;
  name: string;
  tone: Tone;
  isOpen: boolean;
  offersDelivery: boolean;
  offersPickup: boolean;
  minOrder: number;
}

export interface CartGroup {
  shop: CartShop;
  lines: CartLine[];
  subtotal: number;
  deliveryFee: number;
  meetsMinimum: boolean;
  ready: boolean;
}

export interface Cart {
  groups: CartGroup[];
  itemCount: number;
}

export function toCart(cart: ApiCart): Cart {
  return {
    itemCount: cart.item_count,
    groups: cart.groups.map((group) => {
      const lines = group.items.map((line): CartLine => ({
        id: line.id,
        variantId: line.variant_id,
        productId: line.product_id,
        productName: line.product_name,
        variantName: line.variant_name,
        price: Number(line.unit_price),
        quantity: line.quantity,
        lineTotal: Number(line.line_total),
        maxQuantity: line.max_quantity,
        problem: line.problem,
      }));
      return {
        shop: {
          id: group.shop.id,
          slug: group.shop.slug,
          name: group.shop.name,
          tone: toneForKey(group.shop.slug),
          isOpen: group.is_accepting_orders,
          offersDelivery: group.shop.offers_delivery,
          offersPickup: group.shop.offers_pickup,
          minOrder: Number(group.shop.min_order_amount),
        },
        lines,
        subtotal: Number(group.subtotal),
        deliveryFee: Number(group.delivery_fee),
        meetsMinimum: group.meets_minimum,
        ready: lines.every((line) => line.problem === null),
      };
    }),
  };
}

export function findLine(cart: Cart | undefined, variantId: string): CartLine | undefined {
  return cart?.groups.flatMap((group) => group.lines).find((line) => line.variantId === variantId);
}

/** What a shopper sees on a cart line that can't be ordered as it stands. */
export function lineProblemText(line: CartLine): string | undefined {
  if (line.problem === "unavailable") return "No longer available";
  if (line.problem === "out_of_stock") {
    return line.maxQuantity === 0 ? "Sold out" : `Only ${line.maxQuantity} left`;
  }
  return undefined;
}

/** How much more the shopper must add to reach the shop's minimum order; 0 once they have. */
export function amountToMinimum(group: Pick<CartGroup, "shop" | "subtotal">): number {
  return Math.max(0, group.shop.minOrder - group.subtotal);
}

/** The cart's total number of items across every shop, or just one shop's. */
export function countItems(cart: Cart | undefined, shopSlug?: string): number {
  return (cart?.groups ?? [])
    .filter((group) => !shopSlug || group.shop.slug === shopSlug)
    .reduce((sum, group) => sum + group.lines.reduce((n, line) => n + line.quantity, 0), 0);
}
