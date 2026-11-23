import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

// TODO(T-5.8): in-memory cart so the UI can be tried end to end; replace with the cart API.

interface CartContextValue {
  quantityOf: (productId: string) => number;
  setQuantity: (productId: string, quantity: number) => void;
  itemCount: number;
}

const CartContext = createContext<CartContextValue | null>(null);

const MAX_QUANTITY = 20;

export function CartProvider({ children }: { children: ReactNode }) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const value = useMemo<CartContextValue>(() => {
    const itemCount = Object.values(quantities).reduce((sum, quantity) => sum + quantity, 0);

    return {
      itemCount,
      quantityOf: (productId) => quantities[productId] ?? 0,
      setQuantity: (productId, quantity) => {
        setQuantities((current) => {
          const next = { ...current };
          const clamped = Math.min(Math.max(quantity, 0), MAX_QUANTITY);
          if (clamped === 0) {
            delete next[productId];
          } else {
            next[productId] = clamped;
          }
          return next;
        });
      },
    };
  }, [quantities]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const cart = useContext(CartContext);
  if (!cart) {
    throw new Error("useCart must be used inside <CartProvider>");
  }
  return cart;
}
