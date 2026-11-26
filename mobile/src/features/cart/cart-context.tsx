import {
  findLine,
  toCart,
  type ApiCart,
  type Cart,
  type CartGroup,
  type CartLine,
} from "@ils/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Snackbar } from "react-native-paper";

import { ApiError } from "~/lib/api-client";
import { useAuth } from "~/lib/auth";
import { addToCart, clearShopFromCart, getCart, setLineQuantity } from "./api";

export type { CartGroup, CartLine };

interface CartContextValue {
  groups: CartGroup[];
  itemCount: number;
  loading: boolean;
  /** How many of this size are in the cart, including a change still on its way to the server. */
  quantityOf: (variantId: string) => number;
  setQuantity: (variantId: string, quantity: number) => void;
  clearShop: (shopId: string) => void;
  refetch: () => void;
  refetching: boolean;
}

const CartContext = createContext<CartContextValue | null>(null);

const EMPTY_CART: Cart = { groups: [], itemCount: 0 };

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // The user id is part of the key, so one person's cart is never shown to the next.
  const cartKey = useMemo(() => ["cart", user?.id] as const, [user?.id]);
  const query = useQuery({
    queryKey: cartKey,
    queryFn: async () => toCart(await getCart()),
    enabled: Boolean(user),
  });
  const { isPending, isRefetching, refetch } = query;
  const cart = query.data ?? EMPTY_CART;

  // Taps show at once. Each size's wanted quantity waits here until the server has caught up.
  const [wanted, setWanted] = useState<Record<string, number>>({});
  const inFlight = useRef(0);
  const [message, setMessage] = useState<string | null>(null);

  const change = useMutation({
    // One at a time and in order, so quick taps on + and - can't overtake each other.
    scope: { id: "cart" },
    mutationFn: async ({
      variantId,
      quantity,
    }: {
      variantId: string;
      quantity: number;
    }): Promise<ApiCart | null> => {
      const line = findLine(queryClient.getQueryData<Cart>(cartKey), variantId);
      if (line) return setLineQuantity(line.id, quantity);
      return quantity > 0 ? addToCart(variantId, quantity) : null;
    },
    onSuccess: (updated) => {
      if (updated) queryClient.setQueryData(cartKey, toCart(updated));
    },
    onError: (error) => {
      setMessage(
        error instanceof ApiError
          ? error.message
          : "We couldn't update your cart. Please try again.",
      );
      void queryClient.invalidateQueries({ queryKey: cartKey });
    },
    onSettled: () => {
      inFlight.current -= 1;
      if (inFlight.current === 0) setWanted({});
    },
  });

  const setQuantity = useCallback(
    (variantId: string, quantity: number) => {
      const clamped = Math.max(0, Math.floor(quantity));
      inFlight.current += 1;
      setWanted((current) => ({ ...current, [variantId]: clamped }));
      change.mutate({ variantId, quantity: clamped });
    },
    [change],
  );

  const clearShop = useCallback(
    (shopId: string) => {
      void clearShopFromCart(shopId).finally(() =>
        queryClient.invalidateQueries({ queryKey: cartKey }),
      );
    },
    [queryClient, cartKey],
  );

  const value = useMemo<CartContextValue>(() => {
    const quantityOf = (variantId: string) =>
      wanted[variantId] ?? findLine(cart, variantId)?.quantity ?? 0;

    // The badge follows taps too: server lines at their wanted quantity, plus sizes not in the cart yet.
    const known = new Set(cart.groups.flatMap((g) => g.lines.map((line) => line.variantId)));
    const fromLines = cart.groups.reduce(
      (sum, group) =>
        sum + group.lines.reduce((inner, line) => inner + quantityOf(line.variantId), 0),
      0,
    );
    const added = Object.entries(wanted)
      .filter(([variantId]) => !known.has(variantId))
      .reduce((sum, [, quantity]) => sum + quantity, 0);

    return {
      groups: cart.groups,
      itemCount: fromLines + added,
      loading: Boolean(user) && isPending,
      quantityOf,
      setQuantity,
      clearShop,
      refetch: () => void refetch(),
      refetching: isRefetching,
    };
  }, [cart, wanted, user, isPending, isRefetching, refetch, setQuantity, clearShop]);

  return (
    <CartContext.Provider value={value}>
      {children}
      <Snackbar visible={message !== null} onDismiss={() => setMessage(null)} duration={4000}>
        {message}
      </Snackbar>
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const cart = useContext(CartContext);
  if (!cart) {
    throw new Error("useCart must be used inside <CartProvider>");
  }
  return cart;
}
