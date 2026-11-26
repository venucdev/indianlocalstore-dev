import type { ApiConversation, ApiMessage, OpenedConversation } from "@ils/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import { useAuth } from "~/lib/auth";

// Chat is refreshed by asking again every few seconds while a screen is open.
const INBOX_REFRESH_MS = 20_000;
const THREAD_REFRESH_MS = 5_000;

// The user id is part of every key, so one person's messages are never shown to the next.
const keys = {
  inbox: (userId: string | undefined) => ["chat", userId, "inbox"] as const,
  unread: (userId: string | undefined) => ["chat", userId, "unread"] as const,
  thread: (userId: string | undefined, id: string) => ["chat", userId, "thread", id] as const,
};

export function useConversations() {
  const { user } = useAuth();
  return useQuery({
    queryKey: keys.inbox(user?.id),
    queryFn: () => api<ApiConversation[]>("/chats/"),
    enabled: Boolean(user),
    refetchInterval: INBOX_REFRESH_MS,
  });
}

/** How many messages are waiting, for the badge on a tab. */
export function useChatUnread() {
  const { user } = useAuth();
  return useQuery({
    queryKey: keys.unread(user?.id),
    queryFn: () => api<{ unread_count: number }>("/chats/unread/"),
    enabled: Boolean(user),
    refetchInterval: INBOX_REFRESH_MS,
    select: (data) => data.unread_count,
  });
}

export function useMessages(conversationId: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: keys.thread(user?.id, conversationId),
    queryFn: () => api<ApiMessage[]>(`/chats/${encodeURIComponent(conversationId)}/messages/`),
    enabled: Boolean(user),
    refetchInterval: THREAD_REFRESH_MS,
  });
}

export function useSendMessage(conversationId: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: (body: string) =>
      api<ApiMessage>(`/chats/${encodeURIComponent(conversationId)}/messages/`, {
        method: "POST",
        body: { body },
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.thread(user?.id, conversationId) }),
        queryClient.invalidateQueries({ queryKey: keys.inbox(user?.id) }),
      ]),
  });
}

export function useMarkRead(conversationId: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: () => api(`/chats/${encodeURIComponent(conversationId)}/read/`, { method: "POST" }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.inbox(user?.id) }),
        queryClient.invalidateQueries({ queryKey: keys.unread(user?.id) }),
      ]),
  });
}

export function useOpenConversation() {
  return useMutation({
    mutationFn: (shopId: string) =>
      api<OpenedConversation>("/chats/open/", { method: "POST", body: { shop_id: shopId } }),
  });
}
