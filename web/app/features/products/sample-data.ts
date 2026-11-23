// Placeholder data until the deals API exists (tracker T-2.8, T-5.6).
import type { Tone } from "~/lib/tone";

export interface SampleDeal {
  id: string;
  name: string;
  variant: string;
  shopName: string;
  icon: string;
  tone: Tone;
  price: number;
  mrp: number;
}

export const sampleDeals: SampleDeal[] = [
  {
    id: "rice-5kg",
    name: "Sona Masoori Rice",
    variant: "5 kg",
    shopName: "Lakshmi General Store",
    icon: "rice_bowl",
    tone: "secondary",
    price: 349,
    mrp: 399,
  },
  {
    id: "toor-dal-1kg",
    name: "Toor Dal",
    variant: "1 kg",
    shopName: "Lakshmi General Store",
    icon: "grain",
    tone: "tertiary",
    price: 165,
    mrp: 185,
  },
  {
    id: "tomato-1kg",
    name: "Farm Fresh Tomatoes",
    variant: "1 kg",
    shopName: "Fresh Basket",
    icon: "nutrition",
    tone: "primary",
    price: 32,
    mrp: 40,
  },
  {
    id: "groundnut-oil-1l",
    name: "Cold-pressed Groundnut Oil",
    variant: "1 L",
    shopName: "Lakshmi General Store",
    icon: "oil_barrel",
    tone: "tertiary",
    price: 210,
    mrp: 245,
  },
  {
    id: "led-bulb-9w",
    name: "LED Bulb 9W Cool White",
    variant: "Pack of 1",
    shopName: "Sri Krishna Electronics",
    icon: "lightbulb",
    tone: "secondary",
    price: 89,
    mrp: 120,
  },
  {
    id: "filter-coffee-500g",
    name: "Filter Coffee Powder",
    variant: "500 g",
    shopName: "Lakshmi General Store",
    icon: "coffee",
    tone: "primary",
    price: 240,
    mrp: 260,
  },
];
