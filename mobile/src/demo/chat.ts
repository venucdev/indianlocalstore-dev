// Chat between the shopper and shops. A shop that isn't being played by the shop owner answers with
// a short canned reply a few seconds later, so a shopper trying the app alone still sees a thread.
import { notify } from "./account";
import { shopDetail } from "./catalog";
import { newId, refuse, requireRole, type Handler, type Role } from "./http";
import { demo, sellerSlug, shopById, snapshot, type Conversation } from "./state";

const MAX_MESSAGE_LENGTH = 1000;
const MESSAGES_PER_PAGE = 50;
const REPLY_AFTER_MS = 3000;

const CANNED_REPLIES = [
  "Thanks for your message! We'll check and get back to you shortly.",
  "Sure, that should be fine. Anything else you need?",
  "Yes, we have it. You can order it right from the app.",
];

function threadsFor(role: Role): Conversation[] {
  const all = demo().conversations;
  return role === "seller" ? all.filter((c) => c.shopSlug === sellerSlug()) : all;
}

const readMarker = (conversation: Conversation, role: Role) =>
  role === "seller" ? conversation.shopReadAt : conversation.customerReadAt;

function unreadIn(conversation: Conversation, role: Role): number {
  const seen = readMarker(conversation, role);
  const theirs = role === "seller" ? "customer" : "shop";
  return conversation.messages.filter((m) => m.from === theirs && (!seen || m.at > seen)).length;
}

function nameFor(conversation: Conversation, role: Role): string {
  return role === "seller"
    ? snapshot.customer.user.full_name
    : shopDetail(conversation.shopSlug).name;
}

const latest = (conversation: Conversation) =>
  conversation.messages[conversation.messages.length - 1];

export const listChats: Handler = (req) => {
  if (req.role === null) refuse(401, "not_authenticated", "Sign in to continue.");
  const role = req.role;
  const rows = threadsFor(role)
    .filter((c) => c.messages.length > 0)
    .sort((a, b) => latest(b).at.localeCompare(latest(a).at))
    .map((c) => ({
      id: c.id,
      shop_id: shopDetail(c.shopSlug).id,
      shop_slug: c.shopSlug,
      with_name: nameFor(c, role),
      last_message: latest(c).body,
      last_message_at: latest(c).at,
      last_message_mine: latest(c).from === (role === "seller" ? "shop" : "customer"),
      unread_count: unreadIn(c, role),
    }));
  return { body: rows };
};

export const chatUnread: Handler = (req) => {
  if (req.role === null) refuse(401, "not_authenticated", "Sign in to continue.");
  const role = req.role;
  return {
    body: { unread_count: threadsFor(role).reduce((n, c) => n + unreadIn(c, role), 0) },
  };
};

export const openChat: Handler = (req) => {
  requireRole(req, "customer");
  const shop = shopById(String(req.body.shop_id ?? ""));
  if (!shop) refuse(409, "shop_unavailable", "This shop isn't available right now.");
  const state = demo();
  let conversation = state.conversations.find((c) => c.shopSlug === shop.slug);
  if (!conversation) {
    conversation = {
      id: newId(),
      shopSlug: shop.slug,
      messages: [],
      customerReadAt: null,
      shopReadAt: null,
    };
    state.conversations.push(conversation);
  }
  return { body: { id: conversation.id, shop_id: shop.id, with_name: shop.name } };
};

function findThread(req: { role: Role | null }, id: string): [Conversation, Role] {
  if (req.role === null) refuse(401, "not_authenticated", "Sign in to continue.");
  // Someone else's thread is "not found", never "forbidden", as on the real server.
  const conversation = threadsFor(req.role).find((c) => c.id === id);
  if (!conversation) refuse(404, "not_found", "Not found.");
  return [conversation, req.role];
}

export const listMessages: Handler = (req) => {
  const [conversation, role] = findThread(req, req.params[0]);
  const mine = role === "seller" ? "shop" : "customer";
  let rows = conversation.messages;
  if (req.query.after) {
    const index = rows.findIndex((m) => m.id === req.query.after);
    if (index < 0) refuse(404, "not_found", "Not found.");
    rows = rows.slice(index + 1, index + 1 + MESSAGES_PER_PAGE);
  } else {
    if (req.query.before) {
      const index = rows.findIndex((m) => m.id === req.query.before);
      if (index < 0) refuse(404, "not_found", "Not found.");
      rows = rows.slice(0, index);
    }
    rows = rows.slice(-MESSAGES_PER_PAGE);
  }
  return {
    body: rows.map((m) => ({ id: m.id, body: m.body, created_at: m.at, mine: m.from === mine })),
  };
};

export const sendMessage: Handler = (req) => {
  const [conversation, role] = findThread(req, req.params[0]);
  const text = String(req.body.body ?? "").trim();
  if (!text) refuse(400, "empty_message", "Write a message first.");
  if (text.length > MAX_MESSAGE_LENGTH) {
    refuse(400, "message_too_long", `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`);
  }

  const now = new Date().toISOString();
  const message = {
    id: newId(),
    body: text,
    at: now,
    from: role === "seller" ? ("shop" as const) : ("customer" as const),
  };
  conversation.messages.push(message);
  // Writing a reply means you have read everything before it.
  if (role === "seller") conversation.shopReadAt = now;
  else conversation.customerReadAt = now;

  const shopName = shopDetail(conversation.shopSlug).name;
  if (role === "customer") {
    if (conversation.shopSlug === sellerSlug()) {
      notify("seller", "chat_message", snapshot.customer.user.full_name, text.slice(0, 120), {
        conversation_id: conversation.id,
        route: `/seller/chats/${conversation.id}`,
      });
    }
    scheduleReply(conversation);
  } else {
    notify("customer", "chat_message", shopName, text.slice(0, 120), {
      conversation_id: conversation.id,
      route: `/chats/${conversation.id}`,
    });
  }
  return {
    status: 201,
    body: { id: message.id, body: message.body, created_at: message.at, mine: true },
  };
};

function scheduleReply(conversation: Conversation) {
  const reply = CANNED_REPLIES[conversation.messages.length % CANNED_REPLIES.length];
  setTimeout(() => {
    conversation.messages.push({
      id: newId(),
      body: reply,
      at: new Date().toISOString(),
      from: "shop",
    });
    notify("customer", "chat_message", shopDetail(conversation.shopSlug).name, reply, {
      conversation_id: conversation.id,
      route: `/chats/${conversation.id}`,
    });
  }, REPLY_AFTER_MS);
}

export const markChatRead: Handler = (req) => {
  const [conversation, role] = findThread(req, req.params[0]);
  const now = new Date().toISOString();
  if (role === "seller") conversation.shopReadAt = now;
  else conversation.customerReadAt = now;
  return { status: 204 };
};
