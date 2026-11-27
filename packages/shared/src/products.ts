import type { ApiCategoryBadge } from "./shop";
import { toneForKey, type Tone } from "./tone";

// TODO(T-0.8): replace the API shapes with types generated from the backend's OpenAPI schema.
export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface ApiVariant {
  id: string;
  name: string;
  price: string;
  sale_price: string | null;
  discount_percent: number;
  in_stock: boolean;
  /** Only sent when ten or fewer are left. */
  stock_left: number | null;
}

export interface ApiShopMini {
  id: string;
  slug: string;
  name: string;
  locality: string;
  is_accepting_orders: boolean;
}

export interface ApiProductCard {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: ApiCategoryBadge;
  price_from: string;
  max_discount_percent: number;
  in_stock: boolean;
  variant_count: number;
  default_variant: ApiVariant;
  /** The first picture, sized for a card. Null when the shop hasn't added one. */
  image?: string | null;
}

export interface ApiProductDetail extends ApiProductCard {
  description: string;
  variants: ApiVariant[];
  shop: ApiShopMini;
  /** Every picture, sized for the product page, first one leading. */
  images?: string[];
}

export interface ApiSearchResult {
  shop: ApiShopMini;
  distance_km: number;
  can_deliver: boolean;
  products: ApiProductCard[];
  more_products: number;
}

export interface ApiDeal {
  variant_id: string;
  product_id: string;
  product_name: string;
  variant_name: string;
  price: string;
  sale_price: string;
  discount_percent: number;
  shop: ApiShopMini;
  distance_km: number;
  can_deliver: boolean;
}

/** Most of one size a single order may hold. Shops with less stock lower it further. */
export const MAX_CART_QUANTITY = 20;

export interface Variant {
  id: string;
  name: string;
  price: number;
  /** The regular price; higher than `price` when the size is on sale. */
  mrp: number;
  discountPercent: number;
  inStock: boolean;
  /** How many remain, known only when stock is nearly gone. */
  stockLeft: number | null;
  maxQuantity: number;
}

export interface ListingShop {
  slug: string;
  name: string;
  isOpen: boolean;
}

export interface Listing {
  productId: string;
  name: string;
  brand: string;
  icon: string;
  tone: Tone;
  variant: Variant;
  variantCount: number;
  /** A picture for the card, or null to show the category icon instead. */
  imageUrl: string | null;
  /** The lowest price across sizes, shown as "From …" when there are several. */
  priceFrom: number;
  shop: ListingShop;
}

export interface ProductPage {
  id: string;
  name: string;
  brand: string;
  description: string;
  icon: string;
  tone: Tone;
  variants: Variant[];
  shop: ListingShop;
  /** Pictures for the page, first one leading. Empty when there are none. */
  imageUrls: string[];
}

export function toVariant(variant: ApiVariant): Variant {
  const price = Number(variant.sale_price ?? variant.price);
  return {
    id: variant.id,
    name: variant.name,
    price,
    mrp: Number(variant.price),
    discountPercent: variant.discount_percent,
    inStock: variant.in_stock,
    stockLeft: variant.stock_left,
    maxQuantity: Math.min(MAX_CART_QUANTITY, variant.stock_left ?? MAX_CART_QUANTITY),
  };
}

export function toListingShop(shop: ApiShopMini): ListingShop {
  return { slug: shop.slug, name: shop.name, isOpen: shop.is_accepting_orders };
}

export function toListing(card: ApiProductCard, shop: ListingShop): Listing {
  return {
    productId: card.id,
    name: card.name,
    brand: card.brand,
    icon: card.category.icon,
    tone: toneForKey(card.id),
    variant: toVariant(card.default_variant),
    variantCount: card.variant_count,
    imageUrl: card.image ?? null,
    priceFrom: Number(card.price_from),
    shop,
  };
}

/** A saved product, shown as a card. The saved list sends each product with its shop. */
export function toWishlistListing(product: ApiProductDetail): Listing {
  return toListing(product, toListingShop(product.shop));
}

export function dealToListing(deal: ApiDeal): Listing {
  const shop = toListingShop(deal.shop);
  return {
    productId: deal.product_id,
    name: deal.product_name,
    brand: "",
    // Deals don't carry the category, so they share one neutral icon.
    icon: "sell",
    tone: toneForKey(deal.product_id),
    variant: {
      id: deal.variant_id,
      name: deal.variant_name,
      price: Number(deal.sale_price),
      mrp: Number(deal.price),
      discountPercent: deal.discount_percent,
      inStock: true,
      stockLeft: null,
      maxQuantity: MAX_CART_QUANTITY,
    },
    variantCount: 1,
    imageUrl: null,
    priceFrom: Number(deal.sale_price),
    shop,
  };
}

export function toProductPage(product: ApiProductDetail): ProductPage {
  return {
    id: product.id,
    name: product.name,
    brand: product.brand,
    description: product.description,
    icon: product.category.icon,
    tone: toneForKey(product.id),
    variants: product.variants.map(toVariant),
    shop: toListingShop(product.shop),
    imageUrls: product.images ?? [],
  };
}
