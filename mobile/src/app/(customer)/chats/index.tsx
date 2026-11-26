import { ChatInboxScreen } from "~/components/ChatInboxScreen";

export default function Chats() {
  return (
    <ChatInboxScreen
      threadPath="/chats/[id]"
      emptyBody="Open a shop and tap Message the shop to ask about an item or an order."
    />
  );
}
