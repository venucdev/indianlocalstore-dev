import { Link } from "react-router";

import { formatChatTime, lastMessageLine } from "@ils/shared";

import { Button } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { useConversations } from "./queries";

/** Everyone the signed-in person has talked to. `basePath` is where each thread lives. */
export function ChatInbox({ basePath, emptyBody }: { basePath: string; emptyBody: string }) {
  const inbox = useConversations();

  if (inbox.isPending) return <LoadingScreen />;
  if (inbox.isError) {
    return (
      <EmptyState
        icon="chat"
        title="We couldn't load your messages"
        body="Check your connection and try again."
        action={<Button onClick={() => inbox.refetch()}>Try again</Button>}
      />
    );
  }
  if (inbox.data.length === 0) {
    return <EmptyState icon="chat" title="No messages yet" body={emptyBody} />;
  }

  return (
    <ul className="chat-list" role="list">
      {inbox.data.map((thread) => (
        <li key={thread.id}>
          <Link to={`${basePath}/${thread.id}`} className="chat-row">
            <span className="chat-row__avatar" aria-hidden="true">
              <Icon name="storefront" />
            </span>
            <span className="chat-row__text">
              <span className="chat-row__name">{thread.with_name}</span>
              <span className="chat-row__preview">{lastMessageLine(thread)}</span>
            </span>
            <span className="chat-row__meta">
              <span className="chat-row__time">{formatChatTime(thread.last_message_at)}</span>
              {thread.unread_count > 0 && (
                <span
                  className="chat-row__badge"
                  aria-label={`${thread.unread_count} unread messages`}
                >
                  {thread.unread_count}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
