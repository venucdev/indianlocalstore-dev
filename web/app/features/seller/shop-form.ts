import { z } from "zod";

import { toApiPhone, toLocalPhone } from "~/features/account/addresses/format";
import type { OpeningHours } from "~/features/shops/hours";
import type { SellerShop, ShopInput } from "./types";

// Typo-catching only. The server checks the same things again, including the coordinates.

export const DAYS = [
  { key: "mon", label: "Monday" },
  { key: "tue", label: "Tuesday" },
  { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" },
  { key: "sat", label: "Saturday" },
  { key: "sun", label: "Sunday" },
] as const;

export const DEFAULT_OPEN = "09:00";
export const DEFAULT_CLOSE = "21:00";

const dayValues = z.object({ open: z.boolean(), from: z.string(), to: z.string() });

/** A number typed into a text box, kept as text until it is sent. */
function amount(label: string, { min = 0, max = Infinity }: { min?: number; max?: number } = {}) {
  return z.string().refine((value) => {
    const number = Number(value);
    return value.trim() !== "" && Number.isFinite(number) && number >= min && number <= max;
  }, `Enter ${label}.`);
}

export const shopSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your shop's name."),
    description: z.string().trim().max(1000, "Keep it under 1000 characters."),
    category: z.string().min(1, "Pick what your shop mainly sells."),
    phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number."),
    line1: z.string().trim().min(3, "Enter the shop's building and street."),
    pincode: z.string().regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code."),
    locality: z.string().trim().min(2, "Enter the area or locality."),
    city: z.string().trim().min(2, "Enter the city."),
    district: z.string().trim(),
    state: z.string().trim().min(2, "Enter the state."),
    latitude: z.string(),
    longitude: z.string(),
    offers_delivery: z.boolean(),
    offers_pickup: z.boolean(),
    delivery_radius_km: amount("a distance between 0.5 and 15 km", { min: 0.5, max: 15 }),
    delivery_fee: amount("a delivery fee, or 0 for free delivery"),
    free_delivery_above: z.string().refine((value) => value === "" || Number(value) >= 0, "Enter an amount, or leave it empty."),
    min_order_amount: amount("a minimum order, or 0 for none"),
    avg_prep_minutes: amount("minutes between 5 and 180", { min: 5, max: 180 }),
    use_hours: z.boolean(),
    hours: z.record(z.string(), dayValues),
  })
  .superRefine((values, context) => {
    if (!values.offers_delivery && !values.offers_pickup) {
      context.addIssue({ code: "custom", path: ["offers_pickup"], message: "Offer delivery, pickup, or both." });
    }
    if (values.latitude === "" || values.longitude === "") {
      context.addIssue({
        code: "custom",
        path: ["latitude"],
        message: "Set your shop's location so shoppers nearby can find you.",
      });
    }
    if (values.use_hours) {
      for (const { key, label } of DAYS) {
        const day = values.hours[key];
        if (day?.open && day.to <= day.from) {
          context.addIssue({ code: "custom", path: ["hours", key, "to"], message: `${label} must close after it opens.` });
        }
      }
    }
  });

export type ShopFormValues = z.infer<typeof shopSchema>;
export type DayFormValues = z.infer<typeof dayValues>;

/** The week as the form shows it: every day filled in, shut days kept with their old times. */
function hoursToValues(hours: OpeningHours | undefined): Record<string, DayFormValues> {
  // No hours at all (a new shop, or one opened by hand) starts as open every day.
  const unset = !hours || Object.keys(hours).length === 0;
  return Object.fromEntries(
    DAYS.map(({ key }) => {
      const day = hours?.[key];
      return [key, { open: unset || Boolean(day), from: day?.open ?? DEFAULT_OPEN, to: day?.close ?? DEFAULT_CLOSE }];
    }),
  );
}

export function shopToValues(shop: SellerShop | undefined, defaultPhone = ""): ShopFormValues {
  return {
    name: shop?.name ?? "",
    description: shop?.description ?? "",
    category: shop?.primary_category ?? "",
    phone: shop ? toLocalPhone(shop.phone) : defaultPhone,
    line1: shop?.line1 ?? "",
    pincode: shop?.pincode ?? "",
    locality: shop?.locality ?? "",
    city: shop?.city ?? "",
    district: shop?.district ?? "",
    state: shop?.state ?? "",
    latitude: shop?.latitude ?? "",
    longitude: shop?.longitude ?? "",
    offers_delivery: shop?.offers_delivery ?? true,
    offers_pickup: shop?.offers_pickup ?? true,
    delivery_radius_km: shop ? String(Number(shop.delivery_radius_km)) : "3",
    delivery_fee: shop ? String(Number(shop.delivery_fee)) : "0",
    free_delivery_above: shop?.free_delivery_above ? String(Number(shop.free_delivery_above)) : "",
    min_order_amount: shop ? String(Number(shop.min_order_amount)) : "0",
    avg_prep_minutes: shop ? String(shop.avg_prep_minutes) : "20",
    // A shop with no published hours is opened and closed by hand, so keep it that way.
    use_hours: shop ? Object.keys(shop.opening_hours).length > 0 : true,
    hours: hoursToValues(shop?.opening_hours),
  };
}

/** The week as the API wants it: shut days are null, and no hours at all means "by hand". */
export function hoursToApi(useHours: boolean, hours: Record<string, DayFormValues>): OpeningHours {
  if (!useHours) return {};
  return Object.fromEntries(
    DAYS.map(({ key }) => {
      const day = hours[key];
      return [key, day?.open ? { open: day.from, close: day.to } : null];
    }),
  );
}

export function valuesToShopInput(values: ShopFormValues): ShopInput {
  return {
    name: values.name.trim(),
    description: values.description.trim(),
    primary_category: values.category,
    phone: toApiPhone(values.phone),
    line1: values.line1.trim(),
    pincode: values.pincode,
    locality: values.locality.trim(),
    city: values.city.trim(),
    district: values.district.trim(),
    state: values.state.trim(),
    latitude: Number(values.latitude).toFixed(6),
    longitude: Number(values.longitude).toFixed(6),
    offers_delivery: values.offers_delivery,
    offers_pickup: values.offers_pickup,
    delivery_radius_km: Number(values.delivery_radius_km).toFixed(1),
    delivery_fee: Number(values.delivery_fee).toFixed(2),
    free_delivery_above: values.free_delivery_above === "" ? null : Number(values.free_delivery_above).toFixed(2),
    min_order_amount: Number(values.min_order_amount).toFixed(2),
    avg_prep_minutes: Number(values.avg_prep_minutes),
    opening_hours: hoursToApi(values.use_hours, values.hours),
  };
}
