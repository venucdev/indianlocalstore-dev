import { PageHeader } from "~/components/ui/PageHeader";
import { ChatInbox } from "~/features/chat/ChatInbox";

export default function SellerChats() {
  return (
    <div className="page page--medium">
      <title>Messages · IndianLocalStore</title>
      <PageHeader title="Messages" fallbackTo="/seller" />
      <ChatInbox
        basePath="/seller/chats"
        emptyBody="When a customer messages your shop, the conversation shows up here."
      />
    </div>
  );
}
