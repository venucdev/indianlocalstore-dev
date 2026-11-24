import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";

import { TERMINAL_STATUSES, type OrderStatus } from "@ils/shared";

import { useAuth } from "~/features/auth/auth-context";
import { useNotifications } from "~/features/notifications/notifications-context";
import { newId } from "~/lib/id";
import { usePersistedState } from "~/lib/storage";
import { orderNotification } from "./order-notifications";

// TODO(T-5.9, T-5.10): browser-side orders so checkout can be tried end to end; replace with the
// orders API. Shop progress below is simulated; real updates will arrive by polling and push.

export type Fulfillment = "delivery" | "pickup";
export type PaymentMethod = "cod" | "online";

export interface OrderItem {
  name: string;
  variantName: string;
  unitPrice: number;
  quantity: number;
}

export interface OrderEvent {
  status: OrderStatus;
  at: string;
}

export interface Order {
  id: string;
  number: string;
  shopSlug: string;
  /** The shop's name when the order was placed. Orders from earlier visits may not have one. */
  shopName?: string;
  shopPhone?: string;
  shopAddress?: string;
  status: OrderStatus;
  fulfillment: Fulfillment;
  paymentMethod: PaymentMethod;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  address?: string;
  note?: string;
  timeline: OrderEvent[];
}

export type NewOrder = Omit<Order, "id" | "number" | "status" | "timeline">;

interface OrdersContextValue {
  orders: Order[];
  findOrder: (id: string) => Order | undefined;
  placeOrder: (order: NewOrder) => Order;
  cancelOrder: (id: string) => void;
}

const OrdersContext = createContext<OrdersContextValue | null>(null);

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

const seedOrders: Order[] = [
  {
    id: "seed-1",
    number: "ILS-7K2M9Q",
    shopSlug: "lakshmi-general-store",
    shopName: "Lakshmi General Store",
    shopPhone: "+91 98450 12345",
    shopAddress: "No. 42, 5th Block, Koramangala, Bengaluru 560095",
    status: "delivered",
    fulfillment: "delivery",
    paymentMethod: "online",
    items: [
      { name: "Sona Masoori Rice", variantName: "5 kg", unitPrice: 349, quantity: 1 },
      { name: "Toor Dal", variantName: "1 kg", unitPrice: 165, quantity: 2 },
    ],
    subtotal: 679,
    deliveryFee: 0,
    total: 679,
    address: "Flat 302, Sunrise Apartments, 5th Block, Koramangala",
    timeline: [
      { status: "pending", at: hoursAgo(50) },
      { status: "accepted", at: hoursAgo(49.9) },
      { status: "preparing", at: hoursAgo(49.7) },
      { status: "out_for_delivery", at: hoursAgo(49.4) },
      { status: "delivered", at: hoursAgo(49) },
    ],
  },
  {
    id: "seed-2",
    number: "ILS-4P8D2X",
    shopSlug: "annapurna-medicals",
    shopName: "Annapurna Medicals",
    shopPhone: "+91 98440 24680",
    shopAddress: "21, Madiwala Main Road, Bengaluru 560068",
    status: "cancelled",
    fulfillment: "pickup",
    paymentMethod: "cod",
    items: [{ name: "Hand Sanitiser", variantName: "500 ml", unitPrice: 175, quantity: 1 }],
    subtotal: 175,
    deliveryFee: 0,
    total: 175,
    timeline: [
      { status: "pending", at: hoursAgo(120) },
      { status: "cancelled", at: hoursAgo(119.8) },
    ],
  },
];

const ORDER_CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function newOrderNumber(): string {
  const code = Array.from({ length: 6 }, () =>
    ORDER_CODE_ALPHABET[Math.floor(Math.random() * ORDER_CODE_ALPHABET.length)],
  ).join("");
  return `ILS-${code}`;
}

const STEP_DELAY_MS = 7_000;

function remainingSteps(order: Order): OrderStatus[] {
  const plan: OrderStatus[] =
    order.fulfillment === "delivery"
      ? ["accepted", "preparing", "out_for_delivery", "delivered"]
      : ["accepted", "preparing", "ready_for_pickup", "delivered"];
  return plan.slice(plan.indexOf(order.status) + 1);
}

export function OrdersProvider({ children }: { children: ReactNode }) {
  const { notify } = useNotifications();
  const { user } = useAuth();
  // One list per account, so a shared browser never shows one person's orders to another.
  const [orders, setOrders, loaded] = usePersistedState<Order[]>(
    `ils.orders.${user?.id ?? "guest"}`,
    seedOrders,
  );

  // Timers read the latest orders through a ref so a cancelled order is never advanced.
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const timers = useRef<number[]>([]);

  const advance = useCallback(
    (orderId: string, status: OrderStatus) => {
      const order = ordersRef.current.find((item) => item.id === orderId);
      if (!order || TERMINAL_STATUSES.includes(order.status)) return;

      setOrders((current) =>
        current.map((item) =>
          item.id === orderId
            ? { ...item, status, timeline: [...item.timeline, { status, at: new Date().toISOString() }] }
            : item,
        ),
      );
      notify(orderNotification(order, status, order.shopName ?? "The shop"));
    },
    [notify, setOrders],
  );

  const scheduleProgress = useCallback(
    (order: Order) => {
      remainingSteps(order).forEach((status, index) => {
        const timer = window.setTimeout(() => advance(order.id, status), (index + 1) * STEP_DELAY_MS);
        timers.current.push(timer);
      });
    },
    [advance],
  );

  // Pick up in-progress orders from an earlier visit once they have been loaded.
  useEffect(() => {
    if (!loaded) return;
    ordersRef.current.filter((order) => !TERMINAL_STATUSES.includes(order.status)).forEach(scheduleProgress);
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
    // Only on first load: new orders schedule themselves in placeOrder.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const value = useMemo<OrdersContextValue>(
    () => ({
      orders,
      findOrder: (id) => orders.find((order) => order.id === id),
      placeOrder: (input) => {
        const order: Order = {
          ...input,
          id: newId(),
          number: newOrderNumber(),
          status: "pending",
          timeline: [{ status: "pending", at: new Date().toISOString() }],
        };
        setOrders((current) => [order, ...current]);
        notify(orderNotification(order, "pending", order.shopName ?? "The shop"));
        scheduleProgress(order);
        return order;
      },
      cancelOrder: (id) => {
        const order = ordersRef.current.find((item) => item.id === id);
        if (!order || order.status !== "pending") return;
        setOrders((current) =>
          current.map((item) =>
            item.id === id
              ? { ...item, status: "cancelled", timeline: [...item.timeline, { status: "cancelled", at: new Date().toISOString() }] }
              : item,
          ),
        );
        notify(orderNotification(order, "cancelled", order.shopName ?? "The shop"));
      },
    }),
    [orders, setOrders, notify, scheduleProgress],
  );

  return <OrdersContext.Provider value={value}>{children}</OrdersContext.Provider>;
}

export function useOrders(): OrdersContextValue {
  const orders = useContext(OrdersContext);
  if (!orders) {
    throw new Error("useOrders must be used inside <OrdersProvider>");
  }
  return orders;
}
