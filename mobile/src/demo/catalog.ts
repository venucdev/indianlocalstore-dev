// What shoppers browse: shops, products, categories, search, deals, and the place lookups. The shop
// owner's own shop is worked out from the live state, so a price or stock change made in the Shop
// tab shows up for shoppers at once. Every other shop comes straight from the snapshot.
import type {
  ApiProductCard,
  ApiProductDetail,
  ApiShopDetail,
  ApiShopSummary,
  ApiVariant,
  SellerProduct,
  SellerVariant,
} from "@ils/shared";

import { newId, refuse, paginate, type Handler, type Req } from "./http";
import { demo, sellerSlug, shopBySlug, snapshot, type StockLogReason } from "./state";

interface CategoryNode {
  name: string;
  slug: string;
  icon: string;
  children?: CategoryNode[];
}

function findCategory(slug: string): CategoryNode | undefined {
  const search = (nodes: CategoryNode[]): CategoryNode | undefined => {
    for (const node of nodes) {
      if (node.slug === slug) return node;
      const inside = node.children ? search(node.children) : undefined;
      if (inside) return inside;
    }
    return undefined;
  };
  return search(snapshot.categories as unknown as CategoryNode[]);
}

export function categoryBadge(slug: string) {
  const category = findCategory(slug);
  return { name: category?.name ?? slug, slug, icon: category?.icon ?? "category" };
}

// --- Sizes and stock, wherever they live --------------------------------------------------------

const OTHER_SHOP_STOCK = 40;

export interface LiveVariant {
  id: string;
  productId: string;
  productName: string;
  variantName: string;
  shopSlug: string;
  price: number;
  salePrice: number | null;
  stock: number;
  active: boolean;
}

export function variantInfo(id: string): LiveVariant | undefined {
  for (const product of demo().products) {
    const variant = product.variants.find((v) => v.id === id);
    if (variant) {
      return {
        id,
        productId: product.id,
        productName: product.name,
        variantName: variant.name,
        shopSlug: sellerSlug(),
        price: Number(variant.price),
        salePrice: variant.sale_price === null ? null : Number(variant.sale_price),
        stock: variant.stock_quantity,
        active: variant.is_active && product.is_available && !product.is_archived,
      };
    }
  }
  for (const detail of Object.values(snapshot.productDetails)) {
    const variant = detail.variants.find((v) => v.id === id);
    if (variant) {
      return {
        id,
        productId: detail.id,
        productName: detail.name,
        variantName: variant.name,
        shopSlug: detail.shop.slug,
        price: Number(variant.price),
        salePrice: variant.sale_price === null ? null : Number(variant.sale_price),
        stock: demo().otherStock.get(id) ?? OTHER_SHOP_STOCK,
        active: true,
      };
    }
  }
  return undefined;
}

export const effectivePrice = (variant: LiveVariant) => variant.salePrice ?? variant.price;

/**
 * Take stock away (a sale) or give it back (a cancelled order). The shop owner's own sizes also get
 * a line in their stock history; other shops' stock is just a number.
 */
export function changeStock(
  id: string,
  change: number,
  reason: StockLogReason = "sale",
  orderId: string | null = null,
): { before: number; after: number } {
  for (const product of demo().products) {
    const variant = product.variants.find((v) => v.id === id);
    if (variant) {
      const before = variant.stock_quantity;
      variant.stock_quantity = Math.max(before + change, 0);
      const moved = variant.stock_quantity - before;
      if (moved !== 0) {
        demo().stockLog.unshift({
          id: newId(),
          variantId: id,
          productName: product.name,
          variantName: variant.name,
          change: moved,
          after: variant.stock_quantity,
          reason,
          orderId,
          note: "",
          at: new Date().toISOString(),
        });
      }
      return { before, after: variant.stock_quantity };
    }
  }
  const state = demo();
  const before = state.otherStock.get(id) ?? OTHER_SHOP_STOCK;
  const after = Math.max(before + change, 0);
  state.otherStock.set(id, after);
  return { before, after };
}

// --- The shop owner's shop, as shoppers see it ----------------------------------------------------

function publicVariant(variant: SellerVariant): ApiVariant {
  const price = Number(variant.price);
  const sale = variant.sale_price === null ? null : Number(variant.sale_price);
  return {
    id: variant.id,
    name: variant.name,
    price: variant.price,
    sale_price: variant.sale_price,
    discount_percent:
      sale !== null && sale < price ? Math.round(((price - sale) / price) * 100) : 0,
    in_stock: variant.stock_quantity > 0,
    stock_left:
      variant.stock_quantity > 0 && variant.stock_quantity <= 10 ? variant.stock_quantity : null,
  };
}

function ownCard(product: SellerProduct): ApiProductCard | null {
  const variants = product.variants.filter((v) => v.is_active).map(publicVariant);
  if (!product.is_available || product.is_archived || variants.length === 0) return null;
  const prices = variants.map((v) => Number(v.sale_price ?? v.price));
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    brand: product.brand,
    category: categoryBadge(product.category),
    price_from: Math.min(...prices).toFixed(2),
    max_discount_percent: Math.max(...variants.map((v) => v.discount_percent)),
    in_stock: variants.some((v) => v.in_stock),
    variant_count: variants.length,
    default_variant: variants.find((v) => v.in_stock) ?? variants[0],
    image: product.images[0]?.url ?? null,
  };
}

function ownMiniShop() {
  const shop = shopBySlug(sellerSlug());
  return {
    id: shop.id,
    slug: shop.slug,
    name: shop.name,
    locality: shop.locality,
    is_accepting_orders: isAccepting(sellerSlug()),
  };
}

export function isAccepting(slug: string): boolean {
  if (slug !== sellerSlug()) return shopBySlug(slug).is_accepting_orders;
  const shop = demo().shop;
  return shop.status === "active" && shop.is_open;
}

/** A shop's rating from the reviews in the demo, so a new review moves it like the real server. */
function liveRating(slug: string): { rating_avg: string; rating_count: number } | null {
  const reviews = demo().reviews.filter((review) => review.shopSlug === slug);
  if (reviews.length === 0) return null;
  const average = reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;
  return { rating_avg: average.toFixed(1), rating_count: reviews.length };
}

/** The shop owner's shop with the owner's latest changes (open or closed, delivery, photos). */
function liveDetail(detail: ApiShopDetail): ApiShopDetail {
  const rated = { ...detail, ...liveRating(detail.slug) };
  if (detail.slug !== sellerSlug()) return rated;
  const own = demo().shop;
  return {
    ...rated,
    is_accepting_orders: isAccepting(detail.slug),
    offers_delivery: own.offers_delivery,
    offers_pickup: own.offers_pickup,
    logo_url: own.logo_url,
    banner_url: own.banner_url,
  } as ApiShopDetail;
}

function liveSummary(summary: ApiShopSummary): ApiShopSummary {
  const rated = { ...summary, ...liveRating(summary.slug) };
  if (summary.slug !== sellerSlug()) return rated;
  const own = demo().shop;
  return {
    ...rated,
    is_accepting_orders: isAccepting(summary.slug),
    offers_pickup: own.offers_pickup,
    logo: own.logo_url,
  };
}

export function shopDetail(slug: string): ApiShopDetail {
  const detail = shopBySlug(slug);
  if (!detail) refuse(404, "not_found", "Not found.");
  return liveDetail(detail);
}

/** The products shoppers can see at a shop. */
export function shopCards(slug: string): ApiProductCard[] {
  if (slug === sellerSlug()) {
    return demo()
      .products.map(ownCard)
      .filter((card): card is ApiProductCard => card !== null);
  }
  return snapshot.shopProducts[slug] ?? [];
}

export function productDetail(id: string): ApiProductDetail {
  const own = demo().products.find((product) => product.id === id);
  if (own) {
    const card = ownCard(own);
    if (!card) refuse(404, "not_found", "Not found.");
    return {
      ...card,
      description: own.description,
      variants: own.variants.filter((v) => v.is_active).map(publicVariant),
      shop: ownMiniShop(),
      images: own.images.map((image) => image.url).filter((url): url is string => url !== null),
    } as ApiProductDetail;
  }
  const detail = snapshot.productDetails[id];
  if (!detail) refuse(404, "not_found", "Not found.");
  return detail;
}

const matches = (card: ApiProductCard, text: string) => {
  const haystack = `${card.name} ${card.brand} ${card.category.name}`.toLowerCase();
  return text
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
};

// --- Routes ------------------------------------------------------------------------------------------

const SEARCH_PRODUCTS_PER_SHOP = 5;

export const nearbyShops: Handler = (req) => {
  const radius = Number(req.query.radius_km) || 5;
  let shops = snapshot.shops.map(liveSummary).filter((shop) => shop.distance_km <= radius);
  if (req.query.category) {
    shops = shops.filter((shop) => shop.primary_category?.slug === req.query.category);
  }
  if (req.query.open_now === "true") shops = shops.filter((shop) => shop.is_accepting_orders);
  shops.sort(
    (a, b) =>
      Number(b.is_accepting_orders) - Number(a.is_accepting_orders) ||
      a.distance_km - b.distance_km,
  );
  return { body: shops };
};

export const nearbyDeals: Handler = (req) => {
  const radius = Number(req.query.radius_km) || 5;
  return { body: snapshot.deals.filter((deal) => deal.distance_km <= radius) };
};

export const shopPage: Handler = (req) => ({ body: shopDetail(req.params[0]) });

export const shopProducts: Handler = (req) => {
  shopDetail(req.params[0]); // a shop that doesn't exist is a 404
  const text = req.query.q?.trim() ?? "";
  const cards = shopCards(req.params[0]).filter((card) => !text || matches(card, text));
  return { body: paginate(cards, req.query, 24) };
};

export const productPage: Handler = (req) => ({ body: productDetail(req.params[0]) });

export const search: Handler = (req: Req) => {
  const text = req.query.q?.trim() ?? "";
  if (text.length < 2) return { body: [] };
  const radius = Number(req.query.radius_km) || 10;

  const groups = snapshot.shops
    .map(liveSummary)
    .filter((shop) => shop.distance_km <= radius)
    .map((shop) => {
      const cards = shopCards(shop.slug).filter((card) => matches(card, text));
      return {
        shop: {
          id: shop.id,
          slug: shop.slug,
          name: shop.name,
          locality: shop.locality,
          is_accepting_orders: shop.is_accepting_orders,
        },
        distance_km: shop.distance_km,
        can_deliver: shop.can_deliver,
        products: cards.slice(0, SEARCH_PRODUCTS_PER_SHOP),
        more_products: Math.max(cards.length - SEARCH_PRODUCTS_PER_SHOP, 0),
        found: cards.length,
      };
    })
    .filter((group) => group.found > 0)
    .sort((a, b) => a.distance_km - b.distance_km)
    .map(({ found: _found, ...group }) => group);
  return { body: groups };
};

export const categories: Handler = () => ({ body: snapshot.categories });

// A few real Bengaluru PIN codes, so the area picker works offline.
const PINCODES: Record<
  string,
  { district: string; offices: string[]; latitude: number; longitude: number }
> = {
  "560095": {
    district: "Bengaluru Urban",
    offices: ["Koramangala VI Block S.O"],
    latitude: 12.9352,
    longitude: 77.6245,
  },
  "560034": {
    district: "Bengaluru Urban",
    offices: ["Koramangala S.O", "Madiwala B.O"],
    latitude: 12.9279,
    longitude: 77.6271,
  },
  "560102": {
    district: "Bengaluru Urban",
    offices: ["HSR Layout S.O"],
    latitude: 12.9116,
    longitude: 77.6474,
  },
  "560068": {
    district: "Bengaluru Urban",
    offices: ["Bommanahalli S.O"],
    latitude: 12.9082,
    longitude: 77.6244,
  },
};

export const pincode: Handler = (req) => {
  const found = PINCODES[req.params[0]];
  if (!found) refuse(404, "not_found", "We don't have that PIN code in the demo.");
  return {
    body: { pincode: req.params[0], state: "Karnataka", ...found },
  };
};

// The browse-by-area lists, built from the same few PIN codes the demo knows.
export const states: Handler = () => ({ body: ["Karnataka"] });

export const districts: Handler = () => ({
  body: [...new Set(Object.values(PINCODES).map((entry) => entry.district))],
});

export const offices: Handler = () => ({
  body: Object.entries(PINCODES).flatMap(([pin, entry]) =>
    entry.offices.map((office) => ({ office_name: office, pincode: pin })),
  ),
});

export const reverseLookup: Handler = () => ({
  body: {
    pincode: "560095",
    office_name: "Koramangala VI Block S.O",
    district: "Bengaluru Urban",
    state: "Karnataka",
  },
});
