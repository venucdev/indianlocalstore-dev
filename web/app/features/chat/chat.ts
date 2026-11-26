import type { ApiConversation, ApiMessage, OpenedConversation } from "@ils/shared";

import { api } from "~/lib/api-client";

export const listConversations = () => api<ApiConversation[]>("/chats/");

export const getUnreadCount = () => api<{ unread_count: number }>("/chats/unread/");

export const openConversation = (shopId: string) =>
  api<OpenedConversation>("/chats/open/", { method: "POST", body: { shop_id: shopId } });

export const listMessages = (conversationId: string) =>
  api<ApiMessage[]>(`/chats/${encodeURIComponent(conversationId)}/messages/`);

export const sendMessage = (conversationId: string, body: string) =>
  api<ApiMessage>(`/chats/${encodeURIComponent(conversationId)}/messages/`, {
    method: "POST",
    body: { body },
  });

export const markConversationRead = (conversationId: string) =>
  api(`/chats/${encodeURIComponent(conversationId)}/read/`, { method: "POST" });
