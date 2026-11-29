import { formatDistance, formatINR, type ShopView } from "@ils/shared";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, Linking, StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Icon, Searchbar, Text, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CartBar } from "~/components/CartBar";
import { CategoryIcon } from "~/components/CategoryIcon";
import { EmptyState } from "~/components/EmptyState";
import { LoadingScreen } from "~/components/LoadingScreen";
import { ProductCard } from "~/components/ProductCard";
import { QueryError } from "~/components/QueryError";
import { SectionHeader } from "~/components/SectionHeader";
import { ShopReviews } from "~/components/ShopReviews";
import { useOpenConversation } from "~/features/chat/queries";
import { useShopProducts } from "~/features/catalog/queries";
import { useShop } from "~/features/shops/queries";
import { ApiError } from "~/lib/api-client";
import { useDebouncedValue } from "~/lib/use-debounced-value";
import { radius, space } from "~/theme/spacing";
import { toneColors } from "~/theme/tone-colors";

export default function Shop() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const shop = useShop(slug);
  const router = useRouter();

  if (shop.isPending) return <LoadingScreen />;

  if (shop.isError) {
    const missing = shop.error instanceof ApiError && shop.error.status === 404;
    return missing ? (
      <EmptyState
        icon="storefront-outline"
        title="We couldn't find that shop"
        body="The link may be old, or the shop may have closed."
        action={
          <Button mode="contained" onPress={() => router.navigate("/nearby")}>
            Browse nearby shops
          </Button>
        }
      />
    ) : (
      <QueryError what="this shop" onRetry={() => void shop.refetch()} />
    );
  }

  return <ShopPage shop={shop.data} />;
}

function ShopPage({ shop }: { shop: ShopView }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState("");
  const text = useDebouncedValue(search.trim());
  const products = useShopProducts({ slug: shop.slug, name: shop.name, isOpen: shop.isOpen }, text);
  const listings = products.data?.listings ?? [];

  const header = (
    <View style={styles.header}>
      <ShopHero shop={shop} />

      {!shop.isOpen ? (
        <View style={[styles.notice, { backgroundColor: theme.colors.tertiaryContainer }]}>
          <Icon source="moon-waning-crescent" size={20} color={theme.colors.onTertiaryContainer} />
          <Text style={[styles.noticeText, { color: theme.colors.onTertiaryContainer }]}>
            Closed right now. You can browse, and order when it opens
            {shop.hours ? ` (today ${shop.hours})` : ""}.
          </Text>
        </View>
      ) : null}

      <ShopAbout shop={shop} />

      <ShopReviews shop={shop} />

      <SectionHeader title="Products" />
      <Searchbar
        placeholder={`Search in ${shop.name}`}
        value={search}
        onChangeText={setSearch}
        returnKeyType="search"
      />
    </View>
  );

  return (
    <View style={[styles.fill, { backgroundColor: theme.colors.background }]}>
      <Stack.Screen options={{ title: shop.name }} />
      <FlatList
        data={listings}
        keyExtractor={(listing) => listing.productId}
        renderItem={({ item }) => <ProductCard listing={item} />}
        ItemSeparatorComponent={Gap}
        ListHeaderComponent={header}
        ListFooterComponent={
          products.hasNextPage ? (
            <Button
              mode="contained-tonal"
              loading={products.isFetchingNextPage}
              onPress={() => void products.fetchNextPage()}
              style={styles.more}
            >
              Show more
            </Button>
          ) : undefined
        }
        ListEmptyComponent={
          products.isPending ? (
            <ActivityIndicator style={styles.loading} />
          ) : products.isError ? (
            <QueryError what="the products" onRetry={() => void products.refetch()} />
          ) : (
            <EmptyState
              icon="magnify"
              title="No products found"
              body={text ? "Try a different word." : "This shop hasn't added products yet."}
            />
          )
        }
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 96 }]}
        keyboardShouldPersistTaps="handled"
      />
      <CartBar shopSlug={shop.slug} />
    </View>
  );
}

function ShopHero({ shop }: { shop: ShopView }) {
  const theme = useTheme();
  const tone = toneColors(theme, shop.tone);
  const deliveryNote = !shop.canDeliver
    ? "Pickup only"
    : shop.deliveryFee === 0
      ? "Free delivery"
      : `${formatINR(shop.deliveryFee)} delivery`;

  return (
    <View
      style={[
        styles.hero,
        { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant },
      ]}
    >
      <View style={styles.heroTop}>
        <View style={[styles.logo, { backgroundColor: tone.container }]}>
          <CategoryIcon name={shop.icon} size={32} color={tone.onContainer} />
        </View>
        <View style={styles.heroText}>
          <Text variant="titleLarge" style={styles.shopName}>
            {shop.name}
          </Text>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            {[shop.categoryName, shop.locality].filter(Boolean).join(" · ")}
          </Text>
        </View>
      </View>

      <View style={styles.facts}>
        <Fact
          icon={shop.isOpen ? "clock-outline" : "moon-waning-crescent"}
          color={theme.colors.onSurfaceVariant}
          text={
            shop.isOpen ? (shop.hours ? `Open · ${shop.hours}` : "Open now") : "Closed right now"
          }
        />
        <Fact
          icon="near-me"
          color={theme.colors.onSurfaceVariant}
          text={`${formatDistance(shop.distanceKm)} away`}
        />
        {shop.rating !== null ? (
          <Fact
            icon="star"
            color={theme.colors.onSurfaceVariant}
            text={`${shop.rating.toFixed(1)} (${shop.ratingCount})`}
          />
        ) : null}
        <Fact
          icon={shop.canDeliver ? "moped" : "shopping-outline"}
          color={theme.colors.onSurfaceVariant}
          text={deliveryNote}
        />
      </View>
    </View>
  );
}

function Fact({ icon, text, color }: { icon: string; text: string; color: string }) {
  return (
    <View style={styles.fact}>
      <Icon source={icon} size={16} color={color} />
      <Text variant="labelLarge" style={{ color }}>
        {text}
      </Text>
    </View>
  );
}

function ShopAbout({ shop }: { shop: ShopView }) {
  const theme = useTheme();
  const router = useRouter();
  const open = useOpenConversation();
  const muted = { color: theme.colors.onSurfaceVariant };

  return (
    <View style={styles.about}>
      <SectionHeader title="About" />
      {shop.description ? <Text variant="bodyMedium">{shop.description}</Text> : null}
      <AboutRow icon="map-marker-outline" text={shop.address} muted={muted} />
      <AboutRow
        icon="phone-outline"
        text={shop.phone}
        muted={muted}
        onPress={() => void Linking.openURL(`tel:${shop.phone.replace(/\s/g, "")}`)}
      />
      <AboutRow
        icon="chat-outline"
        text={open.isPending ? "Opening chat…" : "Message the shop"}
        muted={muted}
        onPress={() => {
          if (open.isPending) return;
          open.mutate(shop.id, {
            onSuccess: (thread) =>
              router.push({
                pathname: "/chats/[id]",
                params: { id: thread.id, name: thread.with_name },
              }),
          });
        }}
      />
      {open.isError ? (
        <Text variant="bodySmall" style={{ color: theme.colors.error }}>
          {open.error instanceof ApiError ? open.error.message : "Couldn't open the chat."}
        </Text>
      ) : null}
      {shop.minOrder > 0 ? (
        <AboutRow
          icon="shopping-outline"
          text={`Minimum order ${formatINR(shop.minOrder)}`}
          muted={muted}
        />
      ) : null}
      {shop.freeDeliveryAbove !== null && shop.canDeliver ? (
        <AboutRow
          icon="moped"
          text={`Free delivery above ${formatINR(shop.freeDeliveryAbove)}`}
          muted={muted}
        />
      ) : null}
    </View>
  );
}

function AboutRow({
  icon,
  text,
  muted,
  onPress,
}: {
  icon: string;
  text: string;
  muted: { color: string };
  onPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.aboutRow}>
      <Icon source={icon} size={20} color={muted.color} />
      <Text
        variant="bodyMedium"
        onPress={onPress}
        style={[styles.aboutText, onPress ? { color: theme.colors.primary } : null]}
      >
        {text}
      </Text>
    </View>
  );
}

const Gap = () => <View style={styles.gap} />;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: space[4], paddingTop: space[2] },
  header: { gap: space[4], marginBottom: space[3] },
  gap: { height: space[3] },
  more: { marginTop: space[4] },
  loading: { marginVertical: space[6] },
  hero: { gap: space[4], padding: space[4], borderWidth: 1, borderRadius: radius.large },
  heroTop: { flexDirection: "row", alignItems: "center", gap: space[4] },
  logo: {
    width: 64,
    height: 64,
    borderRadius: radius.large,
    alignItems: "center",
    justifyContent: "center",
  },
  heroText: { flex: 1, gap: 2 },
  shopName: { fontWeight: "700" },
  facts: { flexDirection: "row", flexWrap: "wrap", columnGap: space[4], rowGap: space[2] },
  fact: { flexDirection: "row", alignItems: "center", gap: space[1] },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    padding: space[4],
    borderRadius: radius.large,
  },
  noticeText: { flex: 1 },
  about: { gap: space[2] },
  aboutRow: { flexDirection: "row", alignItems: "flex-start", gap: space[3] },
  aboutText: { flex: 1 },
});
