// Placeholder data until the nearby-shops API exists (tracker T-2.5, T-5.6).
import type { Tone } from "~/lib/tone";

export interface SampleShop {
  slug: string;
  name: string;
  tagline: string;
  locality: string;
  icon: string;
  tone: Tone;
  distanceKm: number;
  rating: number | null;
  ratingCount: number;
  isOpen: boolean;
  opensAt?: string;
  canDeliver: boolean;
  prepMinutes: number;
  freeDelivery: boolean;
}

export const sampleShops: SampleShop[] = [
  {
    slug: "lakshmi-general-store",
    name: "Lakshmi General Store",
    tagline: "Staples, snacks and household needs",
    locality: "Koramangala 5th Block",
    icon: "local_grocery_store",
    tone: "primary",
    distanceKm: 0.4,
    rating: 4.8,
    ratingCount: 120,
    isOpen: true,
    canDeliver: true,
    prepMinutes: 30,
    freeDelivery: true,
  },
  {
    slug: "fresh-basket-fruits-vegetables",
    name: "Fresh Basket",
    tagline: "Fruits and vegetables, picked this morning",
    locality: "Koramangala 6th Block",
    icon: "nutrition",
    tone: "tertiary",
    distanceKm: 0.7,
    rating: 4.5,
    ratingCount: 64,
    isOpen: true,
    canDeliver: true,
    prepMinutes: 25,
    freeDelivery: false,
  },
  {
    slug: "nandini-milk-bakery",
    name: "Nandini Milk & Bakery",
    tagline: "Fresh bread, milk and sweets",
    locality: "Jyoti Nivas College Road",
    icon: "bakery_dining",
    tone: "secondary",
    distanceKm: 0.9,
    rating: 4.9,
    ratingCount: 210,
    isOpen: false,
    opensAt: "6 AM",
    canDeliver: true,
    prepMinutes: 20,
    freeDelivery: true,
  },
  {
    slug: "sri-krishna-electronics",
    name: "Sri Krishna Electronics",
    tagline: "Chargers, bulbs, fans and repairs",
    locality: "Koramangala 1st Block",
    icon: "devices",
    tone: "primary",
    distanceKm: 1.2,
    rating: 4.6,
    ratingCount: 85,
    isOpen: true,
    canDeliver: false,
    prepMinutes: 15,
    freeDelivery: false,
  },
  {
    slug: "annapurna-medicals",
    name: "Annapurna Medicals",
    tagline: "Licensed pharmacy, open late",
    locality: "Madiwala",
    icon: "local_pharmacy",
    tone: "secondary",
    distanceKm: 1.6,
    rating: 4.7,
    ratingCount: 52,
    isOpen: true,
    canDeliver: true,
    prepMinutes: 20,
    freeDelivery: true,
  },
  {
    slug: "shree-hardware-paints",
    name: "Shree Hardware & Paints",
    tagline: "Tools, fittings and paint mixing",
    locality: "Adugodi",
    icon: "hardware",
    tone: "tertiary",
    distanceKm: 2.3,
    rating: null,
    ratingCount: 0,
    isOpen: true,
    canDeliver: true,
    prepMinutes: 40,
    freeDelivery: false,
  },
];

export interface SampleCategory {
  slug: string;
  name: string;
  icon: string;
  tone: Tone;
}

export const sampleCategories: SampleCategory[] = [
  { slug: "grocery", name: "Grocery", icon: "local_grocery_store", tone: "primary" },
  { slug: "fruits-vegetables", name: "Fruits & Veg", icon: "nutrition", tone: "tertiary" },
  { slug: "dairy-bakery", name: "Dairy & Bakery", icon: "bakery_dining", tone: "secondary" },
  { slug: "pharmacy", name: "Pharmacy", icon: "local_pharmacy", tone: "secondary" },
  { slug: "electronics", name: "Electronics", icon: "devices", tone: "primary" },
  { slug: "hardware", name: "Hardware", icon: "hardware", tone: "tertiary" },
  { slug: "stationery", name: "Stationery", icon: "edit_note", tone: "primary" },
  { slug: "home-kitchen", name: "Home & Kitchen", icon: "kitchen", tone: "tertiary" },
];

export interface SamplePromo {
  id: string;
  title: string;
  body: string;
  cta: string;
  to: string;
  icon: string;
  tone: Tone;
}

export const samplePromos: SamplePromo[] = [
  {
    id: "fresh",
    title: "Fresh veggies in 20 minutes",
    body: "From farms around Bengaluru, picked this morning",
    cta: "Shop fresh",
    to: "/categories",
    icon: "nutrition",
    tone: "primary",
  },
  {
    id: "staples",
    title: "Up to 25% off staples",
    body: "Rice, dal and oil from shops on your street",
    cta: "See deals",
    to: "/nearby",
    icon: "sell",
    tone: "tertiary",
  },
  {
    id: "pharmacy",
    title: "Medicines at your door",
    body: "Licensed pharmacies within 2 km of you",
    cta: "Order now",
    to: "/categories",
    icon: "local_pharmacy",
    tone: "secondary",
  },
];
