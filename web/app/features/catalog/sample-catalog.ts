// TODO(T-2.8, T-5.7): sample data, replace with the catalog API.
import type { Tone } from "~/lib/tone";

export interface SampleVariant {
  id: string;
  name: string;
  price: number;
  mrp: number;
  stock: number;
}

export interface SampleProduct {
  id: string;
  shopSlug: string;
  categorySlug: string;
  name: string;
  brand?: string;
  description: string;
  icon: string;
  tone: Tone;
  variants: SampleVariant[];
}

type VariantInput = [name: string, price: number, mrp: number, stock: number];

function product(
  id: string,
  shopSlug: string,
  categorySlug: string,
  name: string,
  icon: string,
  tone: Tone,
  description: string,
  variants: VariantInput[],
  brand?: string,
): SampleProduct {
  return {
    id,
    shopSlug,
    categorySlug,
    name,
    brand,
    description,
    icon,
    tone,
    variants: variants.map(([variantName, price, mrp, stock], index) => ({
      id: `${id}:${index}`,
      name: variantName,
      price,
      mrp,
      stock,
    })),
  };
}

export const sampleProducts: SampleProduct[] = [
  // Lakshmi General Store
  product("sona-masoori-rice", "lakshmi-general-store", "grocery", "Sona Masoori Rice", "rice_bowl", "secondary",
    "Medium-grain raw rice, aged for softer cooked grains. Everyday rice for meals, idli and dosa batter.",
    [["5 kg", 349, 399, 24], ["10 kg", 679, 760, 12], ["25 kg", 1650, 1850, 3]]),
  product("toor-dal", "lakshmi-general-store", "grocery", "Toor Dal", "grain", "tertiary",
    "Polished arhar dal that cooks soft and creamy. Sorted and packed in the shop.",
    [["500 g", 88, 98, 40], ["1 kg", 165, 185, 30]]),
  product("groundnut-oil", "lakshmi-general-store", "grocery", "Cold-pressed Groundnut Oil", "oil_barrel", "tertiary",
    "Wood-pressed groundnut oil with the natural aroma. Good for deep frying and tadka.",
    [["1 L", 210, 245, 18], ["5 L", 1020, 1180, 2]]),
  product("filter-coffee-powder", "lakshmi-general-store", "grocery", "Filter Coffee Powder", "coffee", "primary",
    "80:20 coffee and chicory blend, ground fresh every morning.",
    [["250 g", 125, 135, 20], ["500 g", 240, 260, 15]]),
  product("whole-wheat-atta", "lakshmi-general-store", "grocery", "Whole Wheat Atta", "bakery_dining", "secondary",
    "Stone-ground whole wheat flour for soft rotis and phulkas.",
    [["5 kg", 265, 285, 22], ["10 kg", 515, 560, 9]], "Chakki Fresh"),
  product("sugar", "lakshmi-general-store", "grocery", "Sugar", "icecream", "primary",
    "Fine-grain white sugar.", [["1 kg", 46, 46, 60]]),

  // Fresh Basket
  product("tomatoes", "fresh-basket-fruits-vegetables", "fruits-vegetables", "Farm Fresh Tomatoes", "nutrition", "primary",
    "Firm, ripe country tomatoes from Hoskote farms. Good for curries and chutneys.",
    [["500 g", 18, 22, 50], ["1 kg", 32, 40, 40]]),
  product("onions", "fresh-basket-fruits-vegetables", "fruits-vegetables", "Onions", "nutrition", "tertiary",
    "Medium-size red onions with a good shelf life.", [["1 kg", 38, 45, 80], ["2 kg", 74, 88, 35]]),
  product("bananas", "fresh-basket-fruits-vegetables", "fruits-vegetables", "Robusta Bananas", "nutrition", "tertiary",
    "Ripe yellow Robusta bananas, sold by the dozen.", [["12 pieces", 55, 65, 25]]),
  product("spinach", "fresh-basket-fruits-vegetables", "fruits-vegetables", "Spinach", "eco", "primary",
    "Tender spinach leaves, cut this morning.", [["1 bunch", 20, 25, 15]]),

  // Nandini Milk & Bakery
  product("toned-milk", "nandini-milk-bakery", "dairy-bakery", "Toned Milk", "water_drop", "primary",
    "Pasteurised toned milk with 3% fat.", [["500 ml", 27, 27, 100], ["1 L", 52, 52, 60]]),
  product("curd", "nandini-milk-bakery", "dairy-bakery", "Fresh Curd", "icecream", "secondary",
    "Thick set curd made from toned milk.", [["500 g", 32, 35, 45]]),
  product("sandwich-bread", "nandini-milk-bakery", "dairy-bakery", "Sandwich Bread", "bakery_dining", "tertiary",
    "Soft white sandwich bread, baked this morning.", [["400 g", 40, 45, 30]]),
  product("salted-butter", "nandini-milk-bakery", "dairy-bakery", "Salted Butter", "bakery_dining", "secondary",
    "Creamy table butter.", [["100 g", 58, 62, 40], ["500 g", 275, 300, 10]]),

  // Sri Krishna Electronics
  product("led-bulb", "sri-krishna-electronics", "electronics", "LED Bulb 9W Cool White", "lightbulb", "secondary",
    "9W LED bulb with a B22 base. 800 lumens, rated for 15,000 hours.",
    [["Pack of 1", 89, 120, 60], ["Pack of 4", 329, 480, 20]]),
  product("fast-charger", "sri-krishna-electronics", "electronics", "Fast Charger 20W", "bolt", "primary",
    "USB-C 20W wall charger with over-heat protection. Cable sold separately.",
    [["20 W", 649, 899, 14]]),
  product("extension-board", "sri-krishna-electronics", "electronics", "Extension Board 4 Socket", "power", "tertiary",
    "4 socket extension board with surge protection and a 2 m cord.", [["2 m", 349, 450, 8]]),

  // Annapurna Medicals
  product("paracetamol-500", "annapurna-medicals", "pharmacy", "Paracetamol 500 mg", "medication", "secondary",
    "Strip of 15 tablets. Take only as directed by a doctor or pharmacist.", [["Strip of 15", 22, 25, 120]]),
  product("hand-sanitiser", "annapurna-medicals", "pharmacy", "Hand Sanitiser", "sanitizer", "primary",
    "70% alcohol-based sanitiser gel.", [["100 ml", 45, 55, 40], ["500 ml", 175, 210, 12]]),
  product("digital-thermometer", "annapurna-medicals", "pharmacy", "Digital Thermometer", "thermostat", "tertiary",
    "Fast-read digital thermometer with a flexible tip and fever alarm.", [["1 piece", 199, 299, 9]]),
  product("vitamin-c", "annapurna-medicals", "pharmacy", "Vitamin C Tablets", "medication", "secondary",
    "500 mg chewable tablets, orange flavour.", [["Strip of 20", 85, 110, 30]]),

  // Shree Hardware & Paints
  product("claw-hammer", "shree-hardware-paints", "hardware", "Claw Hammer", "hardware", "tertiary",
    "Forged steel head with a fibreglass handle and rubber grip.", [["450 g", 245, 310, 11]]),
  product("screwdriver-set", "shree-hardware-paints", "hardware", "Screwdriver Set", "build", "secondary",
    "6-piece set with flat and Phillips heads in a roll pouch.", [["6 pieces", 299, 399, 16]]),
  product("wall-putty", "shree-hardware-paints", "hardware", "Wall Putty", "format_paint", "primary",
    "White cement-based putty for smooth interior walls.", [["5 kg", 285, 340, 20], ["20 kg", 980, 1150, 6]]),
  product("paint-brush", "shree-hardware-paints", "hardware", "Paint Brush", "brush", "tertiary",
    "Soft-bristle brush with a wooden handle.", [["2 inch", 55, 70, 45], ["4 inch", 95, 120, 30]]),
];

export const findProduct = (id: string) => sampleProducts.find((p) => p.id === id);

export interface VariantLookup {
  product: SampleProduct;
  variant: SampleVariant;
}

export function findVariant(variantId: string): VariantLookup | undefined {
  const productId = variantId.split(":")[0];
  const product = findProduct(productId);
  const variant = product?.variants.find((v) => v.id === variantId);
  return product && variant ? { product, variant } : undefined;
}

export function discountPercent(variant: SampleVariant): number {
  return Math.round(((variant.mrp - variant.price) / variant.mrp) * 100);
}

/** A product shown in a grid or row: one variant plus the product it belongs to. */
export interface Listing {
  product: SampleProduct;
  variant: SampleVariant;
}

export function listingFor(product: SampleProduct): Listing {
  return { product, variant: product.variants[0] };
}

/** Best discounts first, one listing per product. */
export function topDeals(limit: number): Listing[] {
  return sampleProducts
    .map((product) => {
      const variant = product.variants.reduce((best, v) => (discountPercent(v) > discountPercent(best) ? v : best));
      return { product, variant };
    })
    .filter(({ variant }) => discountPercent(variant) >= 10)
    .sort((a, b) => discountPercent(b.variant) - discountPercent(a.variant))
    .slice(0, limit);
}

export function searchProducts(query: string): SampleProduct[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  return sampleProducts.filter((p) =>
    [p.name, p.brand ?? "", p.description].some((text) => text.toLowerCase().includes(needle)),
  );
}
