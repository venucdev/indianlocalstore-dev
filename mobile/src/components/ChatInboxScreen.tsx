import { formatChatTime, lastMessageLine } from "@ils/shared";
import { useRouter, type Href } from "expo-router";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, Icon, Text, TouchableRipple, useTheme } from "react-native-paper";

import { useConversations } from "~/features/chat/queries";
import { radius, space } from "~/theme/spacing";
import { EmptyState } from "./EmptyState";
import { QueryError } from "./QueryError";
import { Screen } from "./Screen";

/** Everyone the signed-in person has talked to. `threadPath` is where each thread opens. */
export function ChatInboxScreen({
  threadPath,
  emptyBody,
  topInset = false,
}: {
  threadPath: "/chats/[id]" | "/chat/[id]";
  emptyBody: string;
  /** Turn on where the screen is a tab, so it clears the top edge itself. */
  topInset?: boolean;
}) {
  const inbox = useConversations();
  const router = useRouter();
  const { colors } = useTheme();
  const threads = inbox.data ?? [];

  return (
    <Screen
      topInset={topInset}
      refreshing={inbox.isRefetching}
      onRefresh={() => void inbox.refetch()}
    >
      {inbox.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {inbox.isError ? (
        <QueryError what="your messages" onRetry={() => void inbox.refetch()} />
      ) : null}
      {inbox.data && threads.length === 0 ? (
        <EmptyState icon="chat-outline" title="No messages yet" body={emptyBody} />
      ) : null}

      {threads.map((thread) => (
        <TouchableRipple
          key={thread.id}
          accessibilityRole="button"
          accessibilityLabel={`${thread.with_name}${
            thread.unread_count > 0 ? `, ${thread.unread_count} unread` : ""
          }`}
          style={[styles.card, { backgroundColor: colors.elevation.level1 }]}
          onPress={() =>
            router.push({
              pathname: threadPath,
              params: { id: thread.id, name: thread.with_name },
            } as Href)
          }
        >
          <View style={styles.row}>
            <View style={[styles.avatar, { backgroundColor: colors.primaryContainer }]}>
              <Icon source="storefront-outline" size={22} color={colors.onPrimaryContainer} />
            </View>
            <View style={styles.text}>
              <Text variant="titleSmall">{thread.with_name}</Text>
              <Text
                variant="bodyMedium"
                numberOfLines={1}
                style={{ color: colors.onSurfaceVariant }}
              >
                {lastMessageLine(thread)}
              </Text>
            </View>
            <View style={styles.meta}>
              <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
                {formatChatTime(thread.last_message_at)}
              </Text>
              {thread.unread_count > 0 ? (
                <View style={[styles.badge, { backgroundColor: colors.primary }]}>
                  <Text variant="labelSmall" style={{ color: colors.onPrimary }}>
                    {thread.unread_count}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </TouchableRipple>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginVertical: space[6] },
  card: { borderRadius: radius.extraLarge },
  row: { flexDirection: "row", alignItems: "center", gap: space[3], padding: space[4] },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: 2 },
  meta: { alignItems: "flex-end", gap: space[1] },
  badge: {
    minWidth: 20,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.full,
    alignItems: "center",
  },
});
