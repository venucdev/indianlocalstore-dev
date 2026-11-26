import type { OpeningHours } from "./hours";

// TODO(T-0.8): replace with types generated from the backend's OpenAPI schema.

export type ShopStatus = "pending_kyc" | "active" | "suspended" | "rejected";

/** The shop as its owner sees it. Money and distances arrive as strings. */
export interface SellerShop {
  id: string;
  slug: string;
  status: ShopStatus;
  /** Why the platform rejected or paused the shop, in its own words. Empty otherwise. */
  status_note: string;
  name: string;
  description: string;
  primary_category: string | null;
  phone: string;
  line1: string;
  locality: string;
  city: string;
  district: string;
  state: string;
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
  is_open: boolean;
  opening_hours: OpeningHours;
  auto_accept_orders: boolean;
  /** The id Cloudinary returned for an upload; empty when there is no photo. */
  logo_public_id: string;
  banner_public_id: string;
  logo_url: string | null;
  banner_url: string | null;
  is_accepting_orders: boolean;
  rating_avg: string;
  rating_count: number;
}

/** What the owner may send. Status, slug and ratings belong to the platform. */
export type ShopInput = Partial<
  Omit<
    SellerShop,
    | "id"
    | "slug"
    | "status"
    | "status_note"
    | "logo_url"
    | "banner_url"
    | "is_accepting_orders"
    | "rating_avg"
    | "rating_count"
  >
>;

export type ShopSwitches = Partial<
  Pick<SellerShop, "is_open" | "auto_accept_orders" | "offers_delivery" | "offers_pickup">
>;

/** How each approval state reads to the owner. An empty message means nothing needs saying. */
export const SHOP_STATUS_DISPLAY: Record<ShopStatus, { label: string; message: string }> = {
  pending_kyc: {
    label: "Waiting for approval",
    message:
      "Our team is checking your shop. You can add products and set things up now. Shoppers will see you once you're approved.",
  },
  active: { label: "Live", message: "" },
  suspended: {
    label: "Paused",
    message:
      "Your shop is paused, so shoppers can't see it. Please contact support to find out why.",
  },
  rejected: {
    label: "Not approved",
    message:
      "We couldn't approve this shop. Update your details and contact support to ask for another look.",
  },
};
