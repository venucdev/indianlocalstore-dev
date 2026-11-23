// TODO(T-2.5, T-5.6): sample data, replace with the nearby-shops API.
import type { Tone } from "~/lib/tone";

export interface SampleShop {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  locality: string;
  address: string;
  phone: string;
  hours: string;
  categorySlug: string;
  icon: string;
  tone: Tone;
  lat: number;
  lng: number;
  deliveryRadiusKm: number;
  rating: number | null;
  ratingCount: number;
  isOpen: boolean;
  opensAt?: string;
  offersDelivery: boolean;
  prepMinutes: number;
  deliveryFee: number;
  freeDeliveryAbove: number | null;
  minOrder: number;
}

export const sampleShops: SampleShop[] = [
  {
    slug: "lakshmi-general-store",
    name: "Lakshmi General Store",
    tagline: "Staples, snacks and household needs",
    description:
      "A family-run store on 5th Block since 1998. Rice, dal, oil and everything for the monthly kitchen run, packed fresh to order.",
    locality: "Koramangala 5th Block",
    address: "No. 42, 5th Block, Koramangala, Bengaluru 560095",
    phone: "+91 98450 12345",
    hours: "7 AM – 10 PM",
    categorySlug: "grocery",
    icon: "local_grocery_store",
    tone: "primary",
    lat: 12.9335,
    lng: 77.6205,
    deliveryRadiusKm: 3,
    rating: 4.8,
    ratingCount: 120,
    isOpen: true,
    offersDelivery: true,
    prepMinutes: 30,
    deliveryFee: 0,
    freeDeliveryAbove: null,
    minOrder: 100,
  },
  {
    slug: "fresh-basket-fruits-vegetables",
    name: "Fresh Basket",
    tagline: "Fruits and vegetables, picked this morning",
    description:
      "Seasonal fruit and vegetables from farms around Hoskote, delivered to the shop every morning at 5 AM.",
    locality: "Koramangala 6th Block",
    address: "17, 6th Block, Koramangala, Bengaluru 560095",
    phone: "+91 98860 54321",
    hours: "6 AM – 9 PM",
    categorySlug: "fruits-vegetables",
    icon: "nutrition",
    tone: "tertiary",
    lat: 12.939,
    lng: 77.631,
    deliveryRadiusKm: 2.5,
    rating: 4.5,
    ratingCount: 64,
    isOpen: true,
    offersDelivery: true,
    prepMinutes: 25,
    deliveryFee: 25,
    freeDeliveryAbove: 299,
    minOrder: 80,
  },
  {
    slug: "nandini-milk-bakery",
    name: "Nandini Milk & Bakery",
    tagline: "Fresh bread, milk and sweets",
    description: "Milk, curd and bread restocked twice a day, plus fresh-baked buns and sweets.",
    locality: "Jyoti Nivas College Road",
    address: "3, Jyoti Nivas College Road, Koramangala, Bengaluru 560034",
    phone: "+91 80 2553 1122",
    hours: "6 AM – 9:30 PM",
    categorySlug: "dairy-bakery",
    icon: "bakery_dining",
    tone: "secondary",
    lat: 12.9285,
    lng: 77.619,
    deliveryRadiusKm: 3,
    rating: 4.9,
    ratingCount: 210,
    isOpen: false,
    opensAt: "6 AM",
    offersDelivery: true,
    prepMinutes: 20,
    deliveryFee: 0,
    freeDeliveryAbove: null,
    minOrder: 50,
  },
  {
    slug: "sri-krishna-electronics",
    name: "Sri Krishna Electronics",
    tagline: "Chargers, bulbs, fans and repairs",
    description:
      "Everyday electronics and electricals, with a repair counter for phones, mixers and small appliances.",
    locality: "Koramangala 1st Block",
    address: "88, 1st Block, Koramangala, Bengaluru 560034",
    phone: "+91 99001 67890",
    hours: "10 AM – 8:30 PM",
    categorySlug: "electronics",
    icon: "devices",
    tone: "primary",
    lat: 12.927,
    lng: 77.619,
    deliveryRadiusKm: 3,
    rating: 4.6,
    ratingCount: 85,
    isOpen: true,
    offersDelivery: false,
    prepMinutes: 15,
    deliveryFee: 0,
    freeDeliveryAbove: null,
    minOrder: 0,
  },
  {
    slug: "annapurna-medicals",
    name: "Annapurna Medicals",
    tagline: "Licensed pharmacy, open late",
    description:
      "Licensed pharmacy with a registered pharmacist on duty. Keep your prescription handy when we call to confirm.",
    locality: "Madiwala",
    address: "21, Madiwala Main Road, Bengaluru 560068",
    phone: "+91 98440 24680",
    hours: "8 AM – 11 PM",
    categorySlug: "pharmacy",
    icon: "local_pharmacy",
    tone: "secondary",
    lat: 12.9226,
    lng: 77.6174,
    deliveryRadiusKm: 4,
    rating: 4.7,
    ratingCount: 52,
    isOpen: true,
    offersDelivery: true,
    prepMinutes: 20,
    deliveryFee: 0,
    freeDeliveryAbove: null,
    minOrder: 0,
  },
  {
    slug: "shree-hardware-paints",
    name: "Shree Hardware & Paints",
    tagline: "Tools, fittings and paint mixing",
    description: "Hand tools, plumbing and electrical fittings, and computerised paint mixing.",
    locality: "Adugodi",
    address: "9, Adugodi Main Road, Bengaluru 560030",
    phone: "+91 98450 77777",
    hours: "9 AM – 8 PM",
    categorySlug: "hardware",
    icon: "hardware",
    tone: "tertiary",
    lat: 12.9457,
    lng: 77.6064,
    deliveryRadiusKm: 4,
    rating: null,
    ratingCount: 0,
    isOpen: true,
    offersDelivery: true,
    prepMinutes: 40,
    deliveryFee: 40,
    freeDeliveryAbove: 500,
    minOrder: 150,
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

export const findShop = (slug: string) => sampleShops.find((shop) => shop.slug === slug);
export const findCategory = (slug: string) => sampleCategories.find((c) => c.slug === slug);

/** Shops that fit the delivery-fee rule for a basket of this size. */
export function deliveryFeeFor(shop: SampleShop, subtotal: number): number {
  if (shop.freeDeliveryAbove !== null && subtotal >= shop.freeDeliveryAbove) return 0;
  return shop.deliveryFee;
}
