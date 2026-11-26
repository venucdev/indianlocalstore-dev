import { useLocation, useParams } from "react-router";

import { PageHeader } from "~/components/ui/PageHeader";
import { ChatThread } from "~/features/chat/ChatThread";
import { useConversations } from "~/features/chat/queries";

/** The shop's name comes from the inbox, or from the page that opened a brand-new thread. */
function useThreadTitle(id: string | undefined) {
  const inbox = useConversations();
  const location = useLocation();
  const named = inbox.data?.find((thread) => thread.id === id)?.with_name;
  const passed = (location.state as { name?: string } | null)?.name;
  return named ?? passed ?? "Messages";
}

export default function ChatThreadPage() {
  const { id } = useParams();
  const title = useThreadTitle(id);

  return (
    <div className="page page--medium">
      <title>{`${title} · IndianLocalStore`}</title>
      <PageHeader title={title} fallbackTo="/chats" />
      {id && <ChatThread conversationId={id} />}
    </div>
  );
}
