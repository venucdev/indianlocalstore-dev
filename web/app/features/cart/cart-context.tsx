import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";

import { useAuth } from "~/features/auth/auth-context";
import { ApiError } from "~/lib/api-client";
import {
  addToCart,
  clearShopFromCart,
  findLine,
  getCart,
  setLineQuantity,
  toCart,
  type ApiCart,
  type Cart,
  type CartGroup,
} from "./cart";

export type { CartGroup, CartLine } from "./cart";

interface CartContextValue {
  groups: CartGroup[];
  itemCount: number;
  /** The cart is still being fetched for the first time. */
  loading: boolean;
  /** How many of this size are in the cart, including a change still on its way to the server. */
  quantityOf: (variantId: string) => number;
  /** Set how many of a size are in the cart. Sends the customer to sign in first if they haven't. */
  setQuantity: (variantId: string, quantity: number) => void;
  /** Takes every item of one shop out of the cart. */
  clearShop: (shopId: string) => void;
  /** A short message about the last thing that went wrong, or null. */
  message: string | null;
  dismissMessage: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

const EMPTY_CART: Cart = { groups: [], itemCount: 0 };

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();

  // The user id is part of the key, so one person's cart is never shown to the next.
  const cartKey = useMemo(() => ["cart", user?.id] as const, [user?.id]);
  const query = useQuery({
    queryKey: cartKey,
    queryFn: async () => toCart(await getCart()),
    enabled: status === "authenticated",
  });
  const cart = query.data ?? EMPTY_CART;

  // Taps show at once. Each size's wanted quantity waits here until the server has caught up.
  const [wanted, setWanted] = useState<Record<string, number>>({});
  const inFlight = useRef(0);
  const [message, setMessage] = useState<string | null>(null);

  const change = useMutation({
    // One at a time and in order, so quick taps on + and - can't overtake each other.
    scope: { id: "cart" },
    mutationFn: async ({ variantId, quantity }: { variantId: string; quantity: number }): Promise<ApiCart | null> => {
      const line = findLine(queryClient.getQueryData<Cart>(cartKey), variantId);
      if (line) return setLineQuantity(line.id, quantity);
      return quantity > 0 ? addToCart(variantId, quantity) : null;
    },
    onSuccess: (updated) => {
      if (updated) queryClient.setQueryData(cartKey, toCart(updated));
    },
    onError: (error) => {
      setMessage(error instanceof ApiError ? error.message : "We couldn't update your cart. Please try again.");
      void queryClient.invalidateQueries({ queryKey: cartKey });
    },
    onSettled: () => {
      inFlight.current -= 1;
      if (inFlight.current === 0) setWanted({});
    },
  });

  const setQuantity = useCallback(
    (variantId: string, quantity: number) => {
      if (status !== "authenticated") {
        const next = encodeURIComponent(location.pathname + location.search);
        navigate(`/login?next=${next}`);
        return;
      }
      const clamped = Math.max(0, Math.floor(quantity));
      inFlight.current += 1;
      setWanted((current) => ({ ...current, [variantId]: clamped }));
      change.mutate({ variantId, quantity: clamped });
    },
    [status, location.pathname, location.search, navigate, change],
  );

  const dismissMessage = useCallback(() => setMessage(null), []);

  const clearShop = useCallback(
    (shopId: string) => {
      void clearShopFromCart(shopId).finally(() => queryClient.invalidateQueries({ queryKey: cartKey }));
    },
    [queryClient, cartKey],
  );

  const value = useMemo<CartContextValue>(() => {
    const quantityOf = (variantId: string) => wanted[variantId] ?? findLine(cart, variantId)?.quantity ?? 0;

    // The badge follows taps too: server lines with their wanted quantity, plus sizes not in the cart yet.
    const known = new Set(cart.groups.flatMap((group) => group.lines.map((line) => line.variantId)));
    const fromLines = cart.groups.reduce(
      (sum, group) => sum + group.lines.reduce((inner, line) => inner + quantityOf(line.variantId), 0),
      0,
    );
    const added = Object.entries(wanted)
      .filter(([variantId]) => !known.has(variantId))
      .reduce((sum, [, quantity]) => sum + quantity, 0);

    return {
      groups: cart.groups,
      itemCount: fromLines + added,
      loading: status === "loading" || (status === "authenticated" && query.isPending),
      quantityOf,
      setQuantity,
      clearShop,
      message,
      dismissMessage,
    };
  }, [cart, wanted, status, query.isPending, setQuantity, clearShop, message, dismissMessage]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const cart = useContext(CartContext);
  if (!cart) {
    throw new Error("useCart must be used inside <CartProvider>");
  }
  return cart;
}
