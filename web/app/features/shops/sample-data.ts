// Placeholder data until the nearby-shops API exists (tracker T-2.5, T-5.6).
export interface SampleShop {
  slug: string;
  name: string;
  locality: string;
  icon: string;
  distanceKm: number;
  rating: number | null;
  ratingCount: number;
  isOpen: boolean;
  canDeliver: boolean;
  prepMinutes: number;
}

export const sampleShops: SampleShop[] = [
  {
    slug: "lakshmi-general-store",
    name: "Lakshmi General Store",
    locality: "Koramangala 5th Block",
    icon: "local_grocery_store",
    distanceKm: 0.4,
    rating: 4.8,
    ratingCount: 120,
    isOpen: true,
    canDeliver: true,
    prepMinutes: 30,
  },
  {
    slug: "fresh-basket-fruits-vegetables",
    name: "Fresh Basket Fruits & Vegetables",
    locality: "Koramangala 6th Block",
    icon: "nutrition",
    distanceKm: 0.7,
    rating: 4.5,
    ratingCount: 64,
    isOpen: true,
    canDeliver: true,
    prepMinutes: 25,
  },
  {
    slug: "nandini-milk-bakery",
    name: "Nandini Milk & Bakery",
    locality: "Jyoti Nivas College Road",
    icon: "bakery_dining",
    distanceKm: 0.9,
    rating: 4.9,
    ratingCount: 210,
    isOpen: false,
    canDeliver: true,
    prepMinutes: 20,
  },
  {
    slug: "sri-krishna-electronics",
    name: "Sri Krishna Electronics",
    locality: "Koramangala 1st Block",
    icon: "devices",
    distanceKm: 1.2,
    rating: 4.6,
    ratingCount: 85,
    isOpen: true,
    canDeliver: false,
    prepMinutes: 15,
  },
  {
    slug: "annapurna-medicals",
    name: "Annapurna Medicals",
    locality: "Madiwala",
    icon: "local_pharmacy",
    distanceKm: 1.6,
    rating: 4.7,
    ratingCount: 52,
    isOpen: true,
    canDeliver: true,
    prepMinutes: 20,
  },
  {
    slug: "shree-hardware-paints",
    name: "Shree Hardware & Paints",
    locality: "Adugodi",
    icon: "hardware",
    distanceKm: 2.3,
    rating: null,
    ratingCount: 0,
    isOpen: true,
    canDeliver: true,
    prepMinutes: 40,
  },
];

export interface SampleCategory {
  slug: string;
  name: string;
  icon: string;
}

export const sampleCategories: SampleCategory[] = [
  { slug: "grocery", name: "Grocery", icon: "local_grocery_store" },
  { slug: "fruits-vegetables", name: "Fruits & Veg", icon: "nutrition" },
  { slug: "dairy-bakery", name: "Dairy & Bakery", icon: "bakery_dining" },
  { slug: "pharmacy", name: "Pharmacy", icon: "local_pharmacy" },
  { slug: "electronics", name: "Electronics", icon: "devices" },
  { slug: "hardware", name: "Hardware", icon: "hardware" },
  { slug: "stationery", name: "Stationery", icon: "edit_note" },
  { slug: "home-kitchen", name: "Home & Kitchen", icon: "kitchen" },
];
