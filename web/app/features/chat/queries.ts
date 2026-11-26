import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "~/features/auth/auth-context";
import {
  getUnreadCount,
  listConversations,
  listMessages,
  markConversationRead,
  openConversation,
  sendMessage,
} from "./chat";

// Chat is refreshed by asking again every few seconds. It is simple, works on any host, and is
// plenty for a shopkeeper and a customer exchanging a few lines.
const INBOX_REFRESH_MS = 20_000;
const THREAD_REFRESH_MS = 5_000;

export const chatKeys = {
  all: (userId: string | undefined) => ["chat", userId] as const,
  inbox: (userId: string | undefined) => ["chat", userId, "inbox"] as const,
  unread: (userId: string | undefined) => ["chat", userId, "unread"] as const,
  thread: (userId: string | undefined, id: string | undefined) =>
    ["chat", userId, "thread", id] as const,
};

export function useConversations() {
  const { user } = useAuth();
  return useQuery({
    queryKey: chatKeys.inbox(user?.id),
    queryFn: listConversations,
    enabled: Boolean(user),
    refetchInterval: INBOX_REFRESH_MS,
  });
}

export function useChatUnread() {
  const { user } = useAuth();
  return useQuery({
    queryKey: chatKeys.unread(user?.id),
    queryFn: getUnreadCount,
    enabled: Boolean(user),
    refetchInterval: INBOX_REFRESH_MS,
    select: (data) => data.unread_count,
  });
}

export function useMessages(conversationId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: chatKeys.thread(user?.id, conversationId),
    queryFn: () => listMessages(conversationId as string),
    enabled: Boolean(user && conversationId),
    refetchInterval: THREAD_REFRESH_MS,
  });
}

export function useSendMessage(conversationId: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: (body: string) => sendMessage(conversationId, body),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: chatKeys.thread(user?.id, conversationId) }),
        queryClient.invalidateQueries({ queryKey: chatKeys.inbox(user?.id) }),
      ]),
  });
}

export function useMarkRead(conversationId: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: () => markConversationRead(conversationId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: chatKeys.inbox(user?.id) }),
        queryClient.invalidateQueries({ queryKey: chatKeys.unread(user?.id) }),
      ]),
  });
}

export function useOpenConversation() {
  return useMutation({ mutationFn: openConversation });
}
