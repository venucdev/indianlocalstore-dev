import { useQueries } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";

import { ApiError } from "~/lib/api-client";
import { useLocationContext } from "~/features/location/location-context";
import { presentShop, shopQueryOptions } from "~/features/shops/queries";
import { deliveryFeeFor, type ShopView } from "~/features/shops/shop-view";
import { usePersistedState } from "~/lib/storage";

// TODO(T-5.8): the cart lives in this browser so the UI can be tried end to end. Each line keeps a
// snapshot of what was added; the cart API (T-3.1) will price and check stock on the server.

/** What the cart needs to know about a size to hold it. */
export interface CartVariant {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string;
  /** What the customer pays for one. */
  price: number;
  shopSlug: string;
  /** The most that can be ordered at once, from stock and the per-order limit. */
  maxQuantity: number;
}

interface StoredLine extends CartVariant {
  quantity: number;
}

export interface CartLine extends StoredLine {
  lineTotal: number;
}

export interface CartGroup {
  shop: ShopView;
  lines: CartLine[];
  subtotal: number;
  deliveryFee: number;
  meetsMinimum: boolean;
}

interface CartContextValue {
  quantityOf: (variantId: string) => number;
  setQuantity: (variant: CartVariant, quantity: number) => void;
  /** Takes every item of one shop out of the cart. */
  clearShop: (shopSlug: string) => void;
  /** One group per shop that has loaded. */
  groups: CartGroup[];
  /** Shops in the cart that are still loading. */
  loading: boolean;
  /** Shops in the cart that no longer exist for customers. Their items can only be removed. */
  unavailableShops: string[];
  itemCount: number;
}

const CartContext = createContext<CartContextValue | null>(null);

// A new key, because the first carts stored sample-shop ids that no longer exist.
const STORAGE_KEY = "ils.cart.v2";

function buildGroup(shop: ShopView, lines: StoredLine[]): CartGroup {
  const priced = lines.map((line) => ({ ...line, lineTotal: line.price * line.quantity }));
  const subtotal = priced.reduce((sum, line) => sum + line.lineTotal, 0);
  return {
    shop,
    lines: priced,
    subtotal,
    deliveryFee: deliveryFeeFor(shop, subtotal),
    meetsMinimum: subtotal >= shop.minOrder,
  };
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { place } = useLocationContext();
  const [lines, setLines] = usePersistedState<StoredLine[]>(STORAGE_KEY, []);

  const shopSlugs = useMemo(() => [...new Set(lines.map((line) => line.shopSlug))], [lines]);
  const shops = useQueries({
    queries: shopSlugs.map((slug) => ({ ...shopQueryOptions(slug, place), select: presentShop })),
    // Only what the cart reads, so it re-renders when a shop arrives, not on every cache tick.
    combine: (results) => results.map(({ data, error, isPending }) => ({ data, error, isPending })),
  });

  const setQuantity = useCallback(
    (variant: CartVariant, quantity: number) => {
      const clamped = Math.min(Math.max(quantity, 0), variant.maxQuantity);
      setLines((current) => {
        if (clamped === 0) return current.filter((line) => line.variantId !== variant.variantId);
        // Spelled out so a cart line passed in whole doesn't drag its derived totals into storage.
        const line: StoredLine = {
          variantId: variant.variantId,
          productId: variant.productId,
          productName: variant.productName,
          variantName: variant.variantName,
          price: variant.price,
          shopSlug: variant.shopSlug,
          maxQuantity: variant.maxQuantity,
          quantity: clamped,
        };
        // Keep a line where it is when its quantity changes, so the cart doesn't shuffle.
        return current.some((existing) => existing.variantId === line.variantId)
          ? current.map((existing) => (existing.variantId === line.variantId ? line : existing))
          : [...current, line];
      });
    },
    [setLines],
  );

  const clearShop = useCallback(
    (shopSlug: string) => setLines((current) => current.filter((line) => line.shopSlug !== shopSlug)),
    [setLines],
  );

  const value = useMemo<CartContextValue>(() => {
    const groups: CartGroup[] = [];
    const unavailableShops: string[] = [];

    shopSlugs.forEach((slug, index) => {
      const { data, error } = shops[index];
      const shopLines = lines.filter((line) => line.shopSlug === slug);
      if (data) {
        groups.push(buildGroup(data, shopLines));
      } else if (error instanceof ApiError && error.status === 404) {
        unavailableShops.push(slug);
      }
    });

    return {
      groups,
      unavailableShops,
      loading: shops.some((shop) => shop.isPending),
      itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
      quantityOf: (variantId) => lines.find((line) => line.variantId === variantId)?.quantity ?? 0,
      setQuantity,
      clearShop,
    };
  }, [lines, shops, shopSlugs, setQuantity, clearShop]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const cart = useContext(CartContext);
  if (!cart) {
    throw new Error("useCart must be used inside <CartProvider>");
  }
  return cart;
}

/** The cart's snapshot of one size, taken from what the customer is looking at. */
export function toCartVariant(
  product: { id: string; name: string; shopSlug: string },
  variant: { id: string; name: string; price: number; maxQuantity: number },
): CartVariant {
  return {
    variantId: variant.id,
    productId: product.id,
    productName: product.name,
    variantName: variant.name,
    price: variant.price,
    shopSlug: product.shopSlug,
    maxQuantity: variant.maxQuantity,
  };
}
