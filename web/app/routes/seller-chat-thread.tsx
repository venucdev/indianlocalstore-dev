import { useParams } from "react-router";

import { PageHeader } from "~/components/ui/PageHeader";
import { ChatThread } from "~/features/chat/ChatThread";
import { useConversations } from "~/features/chat/queries";

export default function SellerChatThread() {
  const { id } = useParams();
  const inbox = useConversations();
  const title = inbox.data?.find((thread) => thread.id === id)?.with_name ?? "Messages";

  return (
    <div className="page page--medium">
      <title>{`${title} · IndianLocalStore`}</title>
      <PageHeader title={title} fallbackTo="/seller/chats" />
      {id && <ChatThread conversationId={id} />}
    </div>
  );
}
