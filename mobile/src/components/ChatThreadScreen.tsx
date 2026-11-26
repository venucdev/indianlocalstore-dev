import { MAX_CHAT_MESSAGE_LENGTH, canSendMessage, formatChatTime } from "@ils/shared";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { ActivityIndicator, IconButton, Text, TextInput, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useMarkRead, useMessages, useSendMessage } from "~/features/chat/queries";
import { ApiError } from "~/lib/api-client";
import { radius, space } from "~/theme/spacing";
import { QueryError } from "./QueryError";

/** One conversation: the messages, newest at the bottom, and a box to write in. */
export function ChatThreadScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const messages = useMessages(id);
  const send = useSendMessage(id);
  const { mutate: markAsRead } = useMarkRead(id);
  const [text, setText] = useState("");

  const newest = messages.data?.at(-1);
  const newestIsTheirs = newest !== undefined && !newest.mine;

  // Looking at a thread with a new message from the other side counts as reading it.
  useEffect(() => {
    if (newest?.id && newestIsTheirs) markAsRead();
  }, [newest?.id, newestIsTheirs, markAsRead]);

  function handleSend() {
    if (!canSendMessage(text) || send.isPending) return;
    send.mutate(text.trim(), { onSuccess: () => setText("") });
  }

  // The list is upside down, so the newest message sits next to the box and the keyboard.
  const newestFirst = [...(messages.data ?? [])].reverse();

  return (
    <KeyboardAvoidingView
      style={[styles.fill, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      <Stack.Screen options={{ title: name ?? "Messages" }} />

      {messages.isPending ? <ActivityIndicator style={styles.loading} /> : null}
      {messages.isError ? (
        <QueryError what="the messages" onRetry={() => void messages.refetch()} />
      ) : null}

      {messages.data ? (
        <FlatList
          data={newestFirst}
          inverted
          keyExtractor={(message) => message.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            // An inverted list also turns its empty message upside down; flip it back.
            <Text style={[styles.empty, { color: colors.onSurfaceVariant }]}>
              Say hello. Replies show up here.
            </Text>
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.bubble,
                item.mine
                  ? [styles.mine, { backgroundColor: colors.primaryContainer }]
                  : [styles.theirs, { backgroundColor: colors.surfaceVariant }],
              ]}
            >
              <Text style={{ color: item.mine ? colors.onPrimaryContainer : colors.onSurface }}>
                {item.body}
              </Text>
              <Text variant="labelSmall" style={[styles.time, { color: colors.onSurfaceVariant }]}>
                {formatChatTime(item.created_at)}
              </Text>
            </View>
          )}
        />
      ) : (
        <View style={styles.fill} />
      )}

      {send.isError ? (
        <Text style={[styles.error, { color: colors.error }]}>
          {send.error instanceof ApiError
            ? send.error.message
            : "We couldn't send that. Please try again."}
        </Text>
      ) : null}

      <View style={[styles.composer, { paddingBottom: insets.bottom + space[2] }]}>
        <TextInput
          mode="outlined"
          style={styles.input}
          placeholder="Write a message"
          accessibilityLabel="Write a message"
          value={text}
          onChangeText={setText}
          maxLength={MAX_CHAT_MESSAGE_LENGTH}
          multiline
        />
        <IconButton
          icon="send"
          mode="contained"
          accessibilityLabel="Send message"
          disabled={!canSendMessage(text) || send.isPending}
          loading={send.isPending}
          onPress={handleSend}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  loading: { marginVertical: space[6] },
  list: { gap: space[2], padding: space[4] },
  empty: { textAlign: "center", marginTop: space[8], transform: [{ scaleY: -1 }] },
  bubble: { maxWidth: "80%", padding: space[3], borderRadius: radius.large, gap: 2 },
  mine: { alignSelf: "flex-end" },
  theirs: { alignSelf: "flex-start" },
  time: { alignSelf: "flex-end" },
  error: { paddingHorizontal: space[4], paddingBottom: space[1] },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: space[2],
    paddingHorizontal: space[3],
  },
  input: { flex: 1, maxHeight: 120 },
});
