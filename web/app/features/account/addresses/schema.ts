import { z } from "zod";

// Typo-catching only. The server checks the same things again, including the coordinates.

export const addressSchema = z.object({
  label: z.enum(["home", "work", "other"]),
  recipient_name: z.string().trim().min(2, "Enter the name of the person receiving the order."),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number."),
  line1: z.string().trim().min(3, "Enter the house, flat or building."),
  line2: z.string().trim(),
  landmark: z.string().trim(),
  pincode: z.string().regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code."),
  locality: z.string().trim().min(2, "Enter the area or locality."),
  city: z.string().trim().min(2, "Enter the city."),
  district: z.string().trim(),
  state: z.string().trim().min(2, "Enter the state."),
  // Empty strings mean "no location yet"; they are sent as null.
  latitude: z.string(),
  longitude: z.string(),
  make_default: z.boolean(),
});

export type AddressValues = z.infer<typeof addressSchema>;
