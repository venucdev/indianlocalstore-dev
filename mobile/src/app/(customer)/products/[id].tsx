import { formatINR, toneForKey, type ProductPage } from "@ils/shared";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Image, ScrollView, StyleSheet, View } from "react-native";
import { Button, Icon, Text, TouchableRipple, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CartBar } from "~/components/CartBar";
import { CategoryIcon } from "~/components/CategoryIcon";
import { EmptyState } from "~/components/EmptyState";
import { FilterChip } from "~/components/FilterChip";
import { LoadingScreen } from "~/components/LoadingScreen";
import { NotifyMeButton } from "~/components/NotifyMeButton";
import { ProductCard } from "~/components/ProductCard";
import { QuantityControl } from "~/components/QuantityControl";
import { QueryError } from "~/components/QueryError";
import { SectionHeader } from "~/components/SectionHeader";
import { WishlistButton } from "~/components/WishlistButton";
import { useCart } from "~/features/cart/cart-context";
import { useProduct, useShopProducts } from "~/features/catalog/queries";
import { ApiError } from "~/lib/api-client";
import { radius, space } from "~/theme/spacing";
import { toneColors } from "~/theme/tone-colors";

export default function Product() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const product = useProduct(id);
  const router = useRouter();

  if (product.isPending) return <LoadingScreen />;

  if (product.isError) {
    const missing = product.error instanceof ApiError && product.error.status === 404;
    return missing ? (
      <EmptyState
        icon="package-variant-closed"
        title="We couldn't find that product"
        body="The shop may have stopped selling it, or the link may be old."
        action={
          <Button mode="contained" onPress={() => router.navigate("/nearby")}>
            Browse nearby shops
          </Button>
        }
      />
    ) : (
      <QueryError what="this product" onRetry={() => void product.refetch()} />
    );
  }

  // Keyed so the chosen size resets when moving to another product.
  return <ProductView key={product.data.id} product={product.data} />;
}

function ProductView({ product }: { product: ProductPage }) {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { quantityOf, setQuantity } = useCart();
  const { shop } = product;

  const firstAvailable = product.variants.find((v) => v.inStock) ?? product.variants[0];
  const [variantId, setVariantId] = useState(firstAvailable.id);
  const variant = product.variants.find((v) => v.id === variantId) ?? firstAvailable;
  const [shown, setShown] = useState(0);

  const tone = toneColors(theme, product.tone);
  const shopTone = toneColors(theme, toneForKey(shop.slug));
  const discount = variant.discountPercent;

  return (
    <View style={styles.fill}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 96 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.media, { backgroundColor: tone.container }]}>
          {product.imageUrls[shown] ? (
            <Image
              source={{ uri: product.imageUrls[shown] }}
              style={styles.photo}
              accessibilityLabel={product.name}
            />
          ) : (
            <CategoryIcon name={product.icon} size={72} color={tone.onContainer} />
          )}
          {discount > 0 ? (
            <View style={[styles.badge, { backgroundColor: theme.colors.error }]}>
              <Text variant="labelMedium" style={{ color: theme.colors.onError }}>
                {discount}% OFF
              </Text>
            </View>
          ) : null}
        </View>
        {product.imageUrls.length > 1 ? (
          <View style={styles.thumbs}>
            {product.imageUrls.map((url, index) => (
              <TouchableRipple
                key={url}
                accessibilityRole="button"
                accessibilityLabel={`Picture ${index + 1} of ${product.imageUrls.length}`}
                onPress={() => setShown(index)}
                style={[
                  styles.thumb,
                  { borderColor: index === shown ? theme.colors.primary : "transparent" },
                ]}
              >
                <Image source={{ uri: url }} style={styles.photo} />
              </TouchableRipple>
            ))}
          </View>
        ) : null}

        <View style={styles.info}>
          {product.brand ? (
            <Text variant="labelLarge" style={{ color: theme.colors.onSurfaceVariant }}>
              {product.brand}
            </Text>
          ) : null}
          <View style={styles.titleRow}>
            <Text variant="headlineSmall" style={[styles.name, styles.flex]}>
              {product.name}
            </Text>
            <WishlistButton productId={product.id} />
          </View>

          <View style={styles.price}>
            <Text variant="headlineSmall" style={styles.sale}>
              {formatINR(variant.price)}
            </Text>
            {discount > 0 ? (
              <>
                <Text
                  variant="bodyLarge"
                  style={[styles.mrp, { color: theme.colors.onSurfaceVariant }]}
                >
                  {formatINR(variant.mrp)}
                </Text>
                <Text variant="labelLarge" style={{ color: theme.colors.primary }}>
                  Save {formatINR(variant.mrp - variant.price)}
                </Text>
              </>
            ) : null}
          </View>
        </View>

        {product.variants.length > 1 ? (
          <View style={styles.section}>
            <Text variant="titleSmall">Size</Text>
            <View style={styles.sizes}>
              {product.variants.map((option) => (
                <FilterChip
                  key={option.id}
                  label={`${option.name} · ${formatINR(option.price)}`}
                  selected={option.id === variant.id}
                  disabled={!option.inStock}
                  onPress={() => setVariantId(option.id)}
                />
              ))}
            </View>
          </View>
        ) : null}

        {variant.stockLeft !== null ? (
          <Text variant="bodyMedium" style={{ color: theme.colors.error }}>
            Only {variant.stockLeft} left in stock
          </Text>
        ) : null}

        <View style={styles.actions}>
          {!variant.inStock ? (
            <View style={styles.soldOut}>
              <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                Sold out
              </Text>
              <NotifyMeButton variantId={variant.id} />
            </View>
          ) : !shop.isOpen ? (
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {shop.name} is closed right now.
            </Text>
          ) : (
            <QuantityControl
              quantity={quantityOf(variant.id)}
              max={variant.maxQuantity}
              label={`${product.name} ${variant.name}`}
              onChange={(quantity) => setQuantity(variant.id, quantity)}
            />
          )}
        </View>

        <TouchableRipple
          onPress={() => router.push({ pathname: "/shops/[slug]", params: { slug: shop.slug } })}
          accessibilityRole="button"
          accessibilityLabel={`Sold by ${shop.name}`}
          style={[styles.shopLink, { backgroundColor: theme.colors.elevation.level1 }]}
        >
          <View style={styles.shopRow}>
            <View style={[styles.shopLogo, { backgroundColor: shopTone.container }]}>
              <Icon source="storefront" size={22} color={shopTone.onContainer} />
            </View>
            <View style={styles.shopText}>
              <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                Sold by
              </Text>
              <Text variant="titleMedium" style={styles.shopName}>
                {shop.name}
              </Text>
            </View>
            <Icon source="chevron-right" size={24} color={theme.colors.onSurfaceVariant} />
          </View>
        </TouchableRipple>

        {product.description ? (
          <View style={styles.section}>
            <Text variant="titleSmall">About this product</Text>
            <Text variant="bodyMedium">{product.description}</Text>
          </View>
        ) : null}

        <MoreFromShop product={product} />
      </ScrollView>
      <CartBar shopSlug={shop.slug} />
    </View>
  );
}

const MORE_COUNT = 6;

function MoreFromShop({ product }: { product: ProductPage }) {
  const { shop } = product;
  const products = useShopProducts(shop, "");
  const others = (products.data?.listings ?? [])
    .filter((item) => item.productId !== product.id)
    .slice(0, MORE_COUNT);

  if (others.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionHeader title={`More from ${shop.name}`} />
      {others.map((item) => (
        <ProductCard key={item.productId} listing={item} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: space[4], paddingHorizontal: space[4], paddingTop: space[2] },
  media: {
    height: 220,
    borderRadius: radius.extraLarge,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  photo: { width: "100%", height: "100%" },
  thumbs: { flexDirection: "row", gap: space[2] },
  thumb: {
    width: 56,
    height: 56,
    borderWidth: 2,
    borderRadius: radius.medium,
    overflow: "hidden",
  },
  badge: {
    position: "absolute",
    top: space[3],
    left: space[3],
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radius.small,
  },
  info: { gap: space[1] },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  flex: { flex: 1 },
  name: { fontWeight: "700" },
  price: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", gap: space[3] },
  sale: { fontWeight: "700" },
  mrp: { textDecorationLine: "line-through" },
  section: { gap: space[2] },
  sizes: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  actions: { alignItems: "flex-start" },
  soldOut: { gap: space[2], alignItems: "flex-start" },
  shopLink: { borderRadius: radius.extraLarge, padding: space[3] },
  shopRow: { flexDirection: "row", alignItems: "center", gap: space[3] },
  shopLogo: {
    width: 44,
    height: 44,
    borderRadius: radius.medium,
    alignItems: "center",
    justifyContent: "center",
  },
  shopText: { flex: 1 },
  shopName: { fontWeight: "600" },
});
