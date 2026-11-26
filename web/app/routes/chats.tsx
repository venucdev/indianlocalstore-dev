import { PageHeader } from "~/components/ui/PageHeader";
import { ChatInbox } from "~/features/chat/ChatInbox";

export default function Chats() {
  return (
    <div className="page page--medium">
      <title>Messages · IndianLocalStore</title>
      <PageHeader title="Messages" fallbackTo="/account" />
      <ChatInbox
        basePath="/chats"
        emptyBody="Open a shop and tap Message to ask about an item or an order."
      />
    </div>
  );
}
