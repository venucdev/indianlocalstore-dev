import { useRouter } from "expo-router";
import { Badge, IconButton } from "react-native-paper";
import { StyleSheet, View } from "react-native";

import { useNotificationFeed } from "~/features/notifications/queries";

/** A bell with the number of unread messages on it. Opens the feed. */
export function NotificationBell({ color }: { color?: string }) {
  const router = useRouter();
  const unread = useNotificationFeed().data?.unreadCount ?? 0;

  return (
    <View>
      <IconButton
        icon={unread > 0 ? "bell-ring" : "bell-outline"}
        iconColor={color}
        accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        onPress={() => router.push("/notifications")}
      />
      {unread > 0 ? (
        <Badge style={styles.badge} size={18}>
          {unread > 9 ? "9+" : unread}
        </Badge>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { position: "absolute", top: 4, right: 4 },
});
