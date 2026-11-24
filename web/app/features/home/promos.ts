// TODO(T-8.x): banners will come from the admin panel; these are fixed for now.
import type { Tone } from "~/lib/tone";

export interface Promo {
  id: string;
  title: string;
  body: string;
  cta: string;
  to: string;
  icon: string;
  tone: Tone;
}

export const promos: Promo[] = [
  {
    id: "fresh",
    title: "Fresh veggies in 20 minutes",
    body: "From farms around Bengaluru, picked this morning",
    cta: "Shop fresh",
    to: "/categories/fruits-vegetables",
    icon: "nutrition",
    tone: "primary",
  },
  {
    id: "staples",
    title: "Up to 25% off staples",
    body: "Rice, dal and oil from shops on your street",
    cta: "See deals",
    to: "/categories/grocery",
    icon: "sell",
    tone: "tertiary",
  },
  {
    id: "pharmacy",
    title: "Medicines at your door",
    body: "Licensed pharmacies within 2 km of you",
    cta: "Order now",
    to: "/categories/pharmacy",
    icon: "local_pharmacy",
    tone: "secondary",
  },
];
