import { toneForKey, type Tone } from "~/lib/tone";
import { hoursToday, type OpeningHours } from "./hours";

// TODO(T-0.8): replace the API shapes with types generated from the backend's OpenAPI schema.
export interface ApiCategoryBadge {
  name: string;
  slug: string;
  icon: string;
}

/** One row of GET /shops/nearby/. */
export interface ApiShopSummary {
  id: string;
  slug: string;
  name: string;
  locality: string;
  primary_category: ApiCategoryBadge | null;
  distance_km: number;
  can_deliver: boolean;
  offers_pickup: boolean;
  delivery_fee: string;
  free_delivery_above: string | null;
  min_order_amount: string;
  is_accepting_orders: boolean;
  avg_prep_minutes: number;
  rating_avg: string;
  rating_count: number;
}

/** GET /shops/{slug}/. Distance and delivery are only filled in when a position was sent. */
export interface ApiShopDetail {
  id: string;
  slug: string;
  name: string;
  description: string;
  primary_category: ApiCategoryBadge | null;
  phone: string;
  line1: string;
  locality: string;
  city: string;
  pincode: string;
  latitude: string;
  longitude: string;
  delivery_radius_km: string;
  offers_delivery: boolean;
  offers_pickup: boolean;
  delivery_fee: string;
  free_delivery_above: string | null;
  min_order_amount: string;
  avg_prep_minutes: number;
  opening_hours: OpeningHours;
  is_accepting_orders: boolean;
  distance_km: number | null;
  can_deliver: boolean | null;
  rating_avg: string;
  rating_count: number;
}

/** What a shop card needs, as seen from the customer's chosen area. */
export interface ShopSummary {
  slug: string;
  name: string;
  locality: string;
  categoryName: string | null;
  categorySlug: string | null;
  icon: string;
  tone: Tone;
  distanceKm: number;
  /** The shop delivers and the customer is inside its delivery radius. */
  canDeliver: boolean;
  offersPickup: boolean;
  /** Switched on and inside today's opening hours. */
  isOpen: boolean;
  prepMinutes: number;
  deliveryFee: number;
  freeDeliveryAbove: number | null;
  minOrder: number;
  rating: number | null;
  ratingCount: number;
}

/** A whole shop page: the summary plus everything about the shop itself. */
export interface ShopView extends ShopSummary {
  description: string;
  address: string;
  phone: string;
  /** Today's hours, or null when the shop publishes none. */
  hours: string | null;
  lat: number;
  lng: number;
  offersDelivery: boolean;
  deliveryRadiusKm: number;
}

const FALLBACK_ICON = "storefront";

const optionalNumber = (value: string | null) => (value === null ? null : Number(value));

function toSummary(shop: ApiShopSummary | ApiShopDetail, distanceKm: number, canDeliver: boolean): ShopSummary {
  const category = shop.primary_category;
  return {
    slug: shop.slug,
    name: shop.name,
    locality: shop.locality,
    categoryName: category?.name ?? null,
    categorySlug: category?.slug ?? null,
    icon: category?.icon ?? FALLBACK_ICON,
    tone: toneForKey(shop.slug),
    distanceKm,
    canDeliver,
    offersPickup: shop.offers_pickup,
    isOpen: shop.is_accepting_orders,
    prepMinutes: shop.avg_prep_minutes,
    deliveryFee: Number(shop.delivery_fee),
    freeDeliveryAbove: optionalNumber(shop.free_delivery_above),
    minOrder: Number(shop.min_order_amount),
    rating: shop.rating_count > 0 ? Number(shop.rating_avg) : null,
    ratingCount: shop.rating_count,
  };
}

export function toShopSummary(shop: ApiShopSummary): ShopSummary {
  return toSummary(shop, shop.distance_km, shop.can_deliver);
}

export function toShopView(shop: ApiShopDetail, now?: Date): ShopView {
  return {
    ...toSummary(shop, shop.distance_km ?? 0, shop.can_deliver ?? false),
    description: shop.description,
    address: [shop.line1, shop.locality, `${shop.city} ${shop.pincode}`].filter(Boolean).join(", "),
    phone: shop.phone,
    hours: hoursToday(shop.opening_hours, now),
    lat: Number(shop.latitude),
    lng: Number(shop.longitude),
    offersDelivery: shop.offers_delivery,
    deliveryRadiusKm: Number(shop.delivery_radius_km),
  };
}

/** The delivery fee for a basket of this size. */
export function deliveryFeeFor(shop: Pick<ShopSummary, "deliveryFee" | "freeDeliveryAbove">, subtotal: number): number {
  if (shop.freeDeliveryAbove !== null && subtotal >= shop.freeDeliveryAbove) return 0;
  return shop.deliveryFee;
}
