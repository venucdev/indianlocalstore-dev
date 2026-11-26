import { ChatInboxScreen } from "~/components/ChatInboxScreen";

export default function SellerMessages() {
  return (
    <ChatInboxScreen
      topInset
      threadPath="/chat/[id]"
      emptyBody="When a customer messages your shop, the conversation shows up here."
    />
  );
}
