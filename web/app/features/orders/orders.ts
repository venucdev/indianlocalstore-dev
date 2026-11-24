import type { OrderStatus } from "@ils/shared";

import { api } from "~/lib/api-client";
import type { Page } from "~/features/catalog/products";
import { queryString } from "~/features/shops/api";

// TODO(T-0.8): replace the API shapes with types generated from the backend's OpenAPI schema.

export type Fulfillment = "delivery" | "pickup";
export type PaymentMethod = "cod" | "online";

export interface ApiOrder {
  id: string;
  number: string;
  status: OrderStatus;
  status_label: string;
  fulfillment_type: Fulfillment;
  payment_method: PaymentMethod;
  payment_status: string;
  shop: {
    id: string;
    slug: string;
    name: string;
    phone: string;
    line1: string;
    locality: string;
    city: string;
    pincode: string;
  };
  items: { product_name: string; variant_name: string; unit_price: string; quantity: number; line_total: string }[];
  subtotal: string;
  delivery_fee: string;
  total_amount: string;
  delivery_address: Record<string, string> | null;
  customer_note: string;
  status_reason: string;
  timeline: { status: OrderStatus; at: string; note: string }[];
  can_cancel: boolean;
  created_at: string;
}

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

/** An order as the customer's screens use it. */
export interface Order {
  id: string;
  number: string;
  status: OrderStatus;
  fulfillment: Fulfillment;
  paymentMethod: PaymentMethod;
  shopSlug: string;
  shopName: string;
  shopPhone: string;
  shopAddress: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  /** Where it is going, for delivery orders. */
  address?: string;
  note?: string;
  /** Why the shop turned the order away or cancelled it, when it did. */
  reason?: string;
  canCancel: boolean;
  timeline: OrderEvent[];
}

/** "Flat 302, Sunrise Apartments, Koramangala, Bengaluru 560095". */
function formatDeliveryAddress(address: Record<string, string>): string {
  const parts = [address.line1, address.line2, address.landmark, address.locality, address.city];
  return `${parts.filter(Boolean).join(", ")} ${address.pincode}`;
}

export function toOrder(order: ApiOrder): Order {
  const shop = order.shop;
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    fulfillment: order.fulfillment_type,
    paymentMethod: order.payment_method,
    shopSlug: shop.slug,
    shopName: shop.name,
    shopPhone: shop.phone,
    shopAddress: `${[shop.line1, shop.locality].filter(Boolean).join(", ")}, ${shop.city} ${shop.pincode}`,
    items: order.items.map((item) => ({
      name: item.product_name,
      variantName: item.variant_name,
      unitPrice: Number(item.unit_price),
      quantity: item.quantity,
    })),
    subtotal: Number(order.subtotal),
    deliveryFee: Number(order.delivery_fee),
    total: Number(order.total_amount),
    address: order.delivery_address ? formatDeliveryAddress(order.delivery_address) : undefined,
    note: order.customer_note || undefined,
    reason: order.status_reason || undefined,
    canCancel: order.can_cancel,
    timeline: order.timeline.map(({ status, at }) => ({ status, at })),
  };
}

export type OrderScope = "active" | "past";

export interface CheckoutInput {
  shop_id: string;
  fulfillment_type: Fulfillment;
  payment_method: PaymentMethod;
  address_id?: string;
  note?: string;
}

export const placeOrder = (input: CheckoutInput, idempotencyKey: string) =>
  api<{ order: ApiOrder }>("/orders/checkout/", {
    method: "POST",
    body: input,
    headers: { "Idempotency-Key": idempotencyKey },
  });

/** The customer's orders, newest first. Without a scope, active and past together. */
export const listOrders = (scope: OrderScope | undefined, page: number) =>
  api<Page<ApiOrder>>(`/orders/?${queryString({ status: scope, page, page_size: 20 })}`);

export const getOrder = (id: string) => api<ApiOrder>(`/orders/${encodeURIComponent(id)}/`);
export const cancelOrder = (id: string) => api<ApiOrder>(`/orders/${encodeURIComponent(id)}/cancel/`, { method: "POST" });
