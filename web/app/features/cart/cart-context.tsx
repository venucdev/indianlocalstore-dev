import { createContext, useContext, useMemo, type ReactNode } from "react";

import { findVariant, type SampleProduct, type SampleVariant } from "~/features/catalog/sample-catalog";
import { useLocationContext, type Place } from "~/features/location/location-context";
import { deliveryFeeFor, findShop } from "~/features/shops/sample-data";
import { toShopView, type ShopView } from "~/features/shops/shop-view";
import { usePersistedState } from "~/lib/storage";

// TODO(T-5.8): browser-side cart so the UI can be tried end to end; replace with the cart API.

export interface CartLine {
  variantId: string;
  quantity: number;
  product: SampleProduct;
  variant: SampleVariant;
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
  setQuantity: (variantId: string, quantity: number) => void;
  clearShop: (shopSlug: string) => void;
  groups: CartGroup[];
  itemCount: number;
}

const CartContext = createContext<CartContextValue | null>(null);

const MAX_QUANTITY = 20;

function buildGroups(quantities: Record<string, number>, place: Place): CartGroup[] {
  const byShop = new Map<string, CartLine[]>();

  for (const [variantId, quantity] of Object.entries(quantities)) {
    const found = findVariant(variantId);
    if (!found) continue;
    const line: CartLine = {
      variantId,
      quantity,
      ...found,
      lineTotal: found.variant.price * quantity,
    };
    byShop.set(found.product.shopSlug, [...(byShop.get(found.product.shopSlug) ?? []), line]);
  }

  const groups: CartGroup[] = [];
  for (const [shopSlug, lines] of byShop) {
    const sample = findShop(shopSlug);
    if (!sample) continue;
    const shop = toShopView(sample, place);
    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
    groups.push({
      shop,
      lines,
      subtotal,
      deliveryFee: deliveryFeeFor(shop, subtotal),
      meetsMinimum: subtotal >= shop.minOrder,
    });
  }
  return groups;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { place } = useLocationContext();
  const [quantities, setQuantities] = usePersistedState<Record<string, number>>("ils.cart", {});

  const value = useMemo<CartContextValue>(() => {
    const groups = buildGroups(quantities, place);
    const itemCount = Object.values(quantities).reduce((sum, quantity) => sum + quantity, 0);

    return {
      groups,
      itemCount,
      quantityOf: (variantId) => quantities[variantId] ?? 0,
      setQuantity: (variantId, quantity) => {
        setQuantities((current) => {
          const next = { ...current };
          const found = findVariant(variantId);
          const limit = Math.min(MAX_QUANTITY, found?.variant.stock ?? MAX_QUANTITY);
          const clamped = Math.min(Math.max(quantity, 0), limit);
          if (clamped === 0) {
            delete next[variantId];
          } else {
            next[variantId] = clamped;
          }
          return next;
        });
      },
      clearShop: (shopSlug) => {
        setQuantities((current) =>
          Object.fromEntries(
            Object.entries(current).filter(([variantId]) => findVariant(variantId)?.product.shopSlug !== shopSlug),
          ),
        );
      },
    };
  }, [quantities, place, setQuantities]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const cart = useContext(CartContext);
  if (!cart) {
    throw new Error("useCart must be used inside <CartProvider>");
  }
  return cart;
}
