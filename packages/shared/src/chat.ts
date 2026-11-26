// TODO(T-0.8): replace with types generated from the backend's OpenAPI schema.

export const MAX_CHAT_MESSAGE_LENGTH = 1000;

/** One row of the inbox, already written from the signed-in person's point of view. */
export interface ApiConversation {
  id: string;
  shop_id: string;
  shop_slug: string;
  /** The other side's name: the shop for a customer, the customer for a shop. */
  with_name: string;
  last_message: string | null;
  last_message_at: string;
  last_message_mine: boolean;
  unread_count: number;
}

export interface ApiMessage {
  id: string;
  body: string;
  created_at: string;
  mine: boolean;
}

/** POST /chats/open/: the thread to go to after tapping "Message the shop". */
export interface OpenedConversation {
  id: string;
  shop_id: string;
  with_name: string;
}

/** What the inbox shows under the name: "You: ..." for our own last message. */
export function lastMessageLine(
  conversation: Pick<ApiConversation, "last_message" | "last_message_mine">,
) {
  if (!conversation.last_message) return "";
  return conversation.last_message_mine
    ? `You: ${conversation.last_message}`
    : conversation.last_message;
}

/** True when a message can be sent: something other than spaces, and not too long. */
export function canSendMessage(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_CHAT_MESSAGE_LENGTH;
}

/** "3 Mar, 4:05 pm" today shows only the time: "4:05 pm". */
export function formatChatTime(iso: string, now: Date = new Date()): string {
  const when = new Date(iso);
  const time = when.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  const sameDay = when.toDateString() === now.toDateString();
  if (sameDay) return time;
  const day = when.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return `${day}, ${time}`;
}
