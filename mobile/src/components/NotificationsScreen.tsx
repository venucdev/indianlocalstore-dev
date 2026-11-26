import {
  formatRelativeTime,
  notificationIcon,
  notificationTone,
  type AppNotification,
} from "@ils/shared";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Text, TouchableRipple, useTheme } from "react-native-paper";

import { routeFor } from "~/features/notifications/routes";
import { useMarkRead, useNotificationFeed } from "~/features/notifications/queries";
import { useAuth } from "~/lib/auth";
import { radius, space } from "~/theme/spacing";
import { CategoryIcon } from "./CategoryIcon";
import { EmptyState } from "./EmptyState";
import { QueryError } from "./QueryError";
import { Screen } from "./Screen";

/** The feed of messages, newest first. Tapping one marks it read and opens what it is about. */
export function NotificationsScreen() {
  const feed = useNotificationFeed();
  const markRead = useMarkRead();
  const { user } = useAuth();
  const router = useRouter();

  const items = feed.data?.notifications ?? [];
  const unread = feed.data?.unreadCount ?? 0;

  function open(item: AppNotification) {
    if (!item.read) markRead.mutate({ ids: [item.id] });
    const target = routeFor(item, user?.role);
    if (target) router.push(target);
  }

  return (
    <Screen topInset={false} refreshing={feed.isRefetching} onRefresh={() => void feed.refetch()}>
      {feed.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {feed.isError ? (
        <QueryError what="your notifications" onRetry={() => void feed.refetch()} />
      ) : null}

      {feed.data && items.length === 0 ? (
        <EmptyState
          icon="bell-outline"
          title="You're all caught up"
          body="Order updates will show up here."
        />
      ) : null}

      {unread > 0 ? (
        <View style={styles.toolbar}>
          <Text variant="labelLarge">{unread} new</Text>
          <Button
            compact
            icon="check-all"
            disabled={markRead.isPending}
            onPress={() => markRead.mutate({ all: true })}
          >
            Mark all read
          </Button>
        </View>
      ) : null}

      {items.map((item) => (
        <NotificationRow key={item.id} item={item} onPress={() => open(item)} />
      ))}
    </Screen>
  );
}

function NotificationRow({ item, onPress }: { item: AppNotification; onPress: () => void }) {
  const theme = useTheme();
  const tone = notificationTone(item);
  const { colors } = theme;
  const palette =
    tone === "success"
      ? { bg: colors.primaryContainer, fg: colors.onPrimaryContainer }
      : tone === "warning"
        ? { bg: colors.tertiaryContainer, fg: colors.onTertiaryContainer }
        : { bg: colors.secondaryContainer, fg: colors.onSecondaryContainer };

  return (
    <TouchableRipple
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}${item.read ? "" : ", unread"}`}
      style={[
        styles.card,
        { backgroundColor: item.read ? colors.elevation.level1 : colors.elevation.level3 },
      ]}
    >
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: palette.bg }]}>
          <CategoryIcon name={notificationIcon(item)} size={22} color={palette.fg} />
        </View>
        <View style={styles.text}>
          <Text variant="titleSmall" style={item.read ? undefined : styles.unread}>
            {item.title}
          </Text>
          {item.body ? (
            <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
              {item.body}
            </Text>
          ) : null}
          <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
            {formatRelativeTime(item.at)}
          </Text>
        </View>
        {!item.read ? <View style={[styles.dot, { backgroundColor: colors.primary }]} /> : null}
      </View>
    </TouchableRipple>
  );
}

const styles = StyleSheet.create({
  loading: { marginVertical: space[6] },
  toolbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  card: { borderRadius: radius.extraLarge },
  row: { flexDirection: "row", alignItems: "flex-start", gap: space[3], padding: space[4] },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: 2 },
  unread: { fontWeight: "700" },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: space[2] },
});
