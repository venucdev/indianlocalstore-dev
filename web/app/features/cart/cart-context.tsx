import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "~/features/auth/auth-context";
import { ApiError } from "~/lib/api-client";
import { readStored, writeStored } from "~/lib/storage";
import {
  findLine,
  guestItemCount,
  parseGuestCart,
  setGuestQuantity,
  toCart,
  type ApiCart,
  type Cart,
  type CartGroup,
  type CartLine,
  type GuestCart,
} from "@ils/shared";
import { addToCart, clearShopFromCart, getCart, setLineQuantity } from "./cart";

// What someone chose before signing in. It is added to their real cart when they do.
const GUEST_CART_KEY = "ils.guestCart";

export type { CartGroup, CartLine };

interface CartContextValue {
  groups: CartGroup[];
  itemCount: number;
  loading: boolean;
  /** How many of this size are in the cart, including a change still on its way to the server. */
  quantityOf: (variantId: string) => number;
  /** Set how many of a size are in the cart. Before sign-in it is kept on this device. */
  setQuantity: (variantId: string, quantity: number) => void;
  clearShop: (shopId: string) => void;
  message: string | null;
  dismissMessage: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

const EMPTY_CART: Cart = { groups: [], itemCount: 0 };

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  const queryClient = useQueryClient();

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

  // The guest cart is read after mount, so the first render matches what the server would send.
  const [guest, setGuest] = useState<GuestCart>({});
  useEffect(() => {
    setGuest(parseGuestCart(readStored<unknown>(GUEST_CART_KEY, {})));
  }, []);

  // Signing in moves what was chosen as a guest into the real cart, once.
  const merging = useRef(false);
  useEffect(() => {
    if (status !== "authenticated" || guestItemCount(guest) === 0 || merging.current) return;
    merging.current = true;

    void (async () => {
      const left: GuestCart = {};
      let moved = 0;
      for (const [variantId, quantity] of Object.entries(guest)) {
        try {
          await addToCart(variantId, quantity);
          moved += quantity;
        } catch (error) {
          // A size that is gone or sold out is dropped. A network problem keeps it for next time.
          if (!(error instanceof ApiError)) left[variantId] = quantity;
        }
      }
      writeStored(GUEST_CART_KEY, left);
      setGuest(left);
      await queryClient.invalidateQueries({ queryKey: cartKey });
      if (moved > 0) {
        setMessage(
          moved === 1
            ? "We added the item you chose earlier to your cart."
            : `We added the ${moved} items you chose earlier to your cart.`,
        );
      }
      merging.current = false;
    })();
  }, [status, guest, queryClient, cartKey]);

  const setQuantity = useCallback(
    (variantId: string, quantity: number) => {
      if (status !== "authenticated") {
        const next = setGuestQuantity(guest, variantId, quantity);
        setGuest(next);
        writeStored(GUEST_CART_KEY, next);
        return;
      }
      const clamped = Math.max(0, Math.floor(quantity));
      inFlight.current += 1;
      setWanted((current) => ({ ...current, [variantId]: clamped }));
      change.mutate({ variantId, quantity: clamped });
    },
    [status, guest, change],
  );

  const dismissMessage = useCallback(() => setMessage(null), []);

  const clearShop = useCallback(
    (shopId: string) => {
      void clearShopFromCart(shopId).finally(() =>
        queryClient.invalidateQueries({ queryKey: cartKey }),
      );
    },
    [queryClient, cartKey],
  );

  const value = useMemo<CartContextValue>(() => {
    // Not signed in yet: the cart is just what this device remembers.
    if (status !== "authenticated") {
      return {
        groups: [],
        itemCount: guestItemCount(guest),
        loading: status === "loading",
        quantityOf: (variantId: string) => guest[variantId] ?? 0,
        setQuantity,
        clearShop,
        message,
        dismissMessage,
      };
    }

    const quantityOf = (variantId: string) =>
      wanted[variantId] ?? findLine(cart, variantId)?.quantity ?? 0;

    // The badge follows taps too: server lines with their wanted quantity, plus sizes not in the cart yet.
    const known = new Set(
      cart.groups.flatMap((group) => group.lines.map((line) => line.variantId)),
    );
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
      loading: query.isPending,
      quantityOf,
      setQuantity,
      clearShop,
      message,
      dismissMessage,
    };
  }, [
    cart,
    guest,
    wanted,
    status,
    query.isPending,
    setQuantity,
    clearShop,
    message,
    dismissMessage,
  ]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const cart = useContext(CartContext);
  if (!cart) {
    throw new Error("useCart must be used inside <CartProvider>");
  }
  return cart;
}
