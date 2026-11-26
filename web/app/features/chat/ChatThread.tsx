import { useEffect, useRef, useState, type FormEvent } from "react";

import { MAX_CHAT_MESSAGE_LENGTH, canSendMessage, formatChatTime } from "@ils/shared";

import { Button } from "~/components/ui/Button";
import { EmptyState } from "~/components/ui/EmptyState";
import { Icon } from "~/components/ui/Icon";
import { LoadingScreen } from "~/components/ui/LoadingScreen";
import { ApiError } from "~/lib/api-client";
import { useMarkRead, useMessages, useSendMessage } from "./queries";

export function ChatThread({ conversationId }: { conversationId: string }) {
  const messages = useMessages(conversationId);
  const send = useSendMessage(conversationId);
  const markRead = useMarkRead(conversationId);
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const count = messages.data?.length ?? 0;
  const latestId = messages.data?.at(-1)?.id;
  const latestIsTheirs = messages.data?.at(-1)?.mine === false;

  // Keep the newest message in view as the thread grows.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [count]);

  // Looking at a thread with a new message from the other side counts as reading it.
  const { mutate: markAsRead } = markRead;
  useEffect(() => {
    if (latestId && latestIsTheirs) markAsRead();
  }, [latestId, latestIsTheirs, markAsRead]);

  if (messages.isPending) return <LoadingScreen />;
  if (messages.isError) {
    const missing = messages.error instanceof ApiError && messages.error.status === 404;
    return (
      <EmptyState
        icon="chat"
        title={missing ? "We couldn't find this conversation" : "We couldn't load the messages"}
        body={missing ? undefined : "Check your connection and try again."}
        action={missing ? undefined : <Button onClick={() => messages.refetch()}>Try again</Button>}
      />
    );
  }

  function handleSubmit(event: Pick<FormEvent, "preventDefault">) {
    event.preventDefault();
    if (!canSendMessage(text) || send.isPending) return;
    send.mutate(text.trim(), { onSuccess: () => setText("") });
  }

  return (
    <div className="chat-thread">
      <div className="chat-messages" role="log" aria-live="polite" aria-label="Messages">
        {messages.data.length === 0 && (
          <p className="chat-empty">Say hello. Replies show up here.</p>
        )}
        {messages.data.map((message) => (
          <div
            key={message.id}
            className={`chat-bubble${message.mine ? " chat-bubble--mine" : ""}`}
          >
            <p>{message.body}</p>
            <span className="chat-bubble__time">{formatChatTime(message.created_at)}</span>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {send.isError && (
        <p className="form-message form-message--error" role="alert">
          {send.error instanceof ApiError
            ? send.error.message
            : "We couldn't send that. Please try again."}
        </p>
      )}

      <form className="chat-composer" onSubmit={handleSubmit}>
        <label className="visually-hidden" htmlFor="chat-text">
          Message
        </label>
        <textarea
          id="chat-text"
          className="chat-composer__input"
          rows={1}
          value={text}
          maxLength={MAX_CHAT_MESSAGE_LENGTH}
          placeholder="Write a message"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // Enter sends; Shift+Enter makes a new line.
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              handleSubmit(event);
            }
          }}
        />
        <button
          type="submit"
          className="chat-composer__send"
          aria-label="Send message"
          disabled={!canSendMessage(text) || send.isPending}
        >
          <Icon name="send" filled />
        </button>
      </form>
    </div>
  );
}
