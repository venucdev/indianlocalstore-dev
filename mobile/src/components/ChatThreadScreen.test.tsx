import { fireEvent, render, screen } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";

import { ChatThreadScreen } from "./ChatThreadScreen";

const mockSend = jest.fn();
const mockMarkRead = jest.fn();
let mockMessages: { id: string; body: string; created_at: string; mine: boolean }[] = [];

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "c1", name: "Lakshmi Stores" }),
  Stack: { Screen: () => null },
}));

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("~/features/chat/queries", () => ({
  useMessages: () => ({ data: mockMessages, isPending: false, isError: false }),
  useSendMessage: () => ({ mutate: mockSend, isPending: false, isError: false }),
  useMarkRead: () => ({ mutate: mockMarkRead }),
}));

async function renderThread() {
  await render(
    <PaperProvider>
      <ChatThreadScreen />
    </PaperProvider>,
  );
}

describe("ChatThreadScreen", () => {
  beforeEach(() => {
    mockSend.mockClear();
    mockMarkRead.mockClear();
    mockMessages = [];
  });

  it("invites the first message when the thread is empty", async () => {
    await renderThread();
    expect(screen.getByText("Say hello. Replies show up here.")).toBeTruthy();
  });

  it("shows the messages", async () => {
    mockMessages = [
      {
        id: "m1",
        body: "Do you have curry leaves?",
        created_at: "2026-03-02T10:00:00Z",
        mine: true,
      },
      { id: "m2", body: "Yes, fresh today.", created_at: "2026-03-02T10:01:00Z", mine: false },
    ];
    await renderThread();
    expect(screen.getByText("Do you have curry leaves?")).toBeTruthy();
    expect(screen.getByText("Yes, fresh today.")).toBeTruthy();
  });

  it("sends the text trimmed", async () => {
    await renderThread();
    await fireEvent.changeText(screen.getByLabelText("Write a message"), "  On my way  ");
    await fireEvent.press(screen.getByLabelText("Send message"));
    expect(mockSend).toHaveBeenCalledWith("On my way", expect.anything());
  });

  it("does not send a blank message", async () => {
    await renderThread();
    await fireEvent.changeText(screen.getByLabelText("Write a message"), "   ");
    await fireEvent.press(screen.getByLabelText("Send message"));
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("marks the thread read when the newest message is from the other side", async () => {
    mockMessages = [
      { id: "m2", body: "Yes, fresh today.", created_at: "2026-03-02T10:01:00Z", mine: false },
    ];
    await renderThread();
    expect(mockMarkRead).toHaveBeenCalled();
  });

  it("does not mark it read when the newest message is our own", async () => {
    mockMessages = [{ id: "m1", body: "Hello", created_at: "2026-03-02T10:00:00Z", mine: true }];
    await renderThread();
    expect(mockMarkRead).not.toHaveBeenCalled();
  });
});
