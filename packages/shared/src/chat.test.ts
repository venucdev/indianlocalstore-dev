import { describe, expect, it } from "vitest";

import { MAX_CHAT_MESSAGE_LENGTH, canSendMessage, formatChatTime, lastMessageLine } from "./chat";

describe("lastMessageLine", () => {
  it("marks our own last message", () => {
    expect(lastMessageLine({ last_message: "On my way", last_message_mine: true })).toBe(
      "You: On my way",
    );
    expect(lastMessageLine({ last_message: "Thanks", last_message_mine: false })).toBe("Thanks");
  });

  it("is empty when nothing was said", () => {
    expect(lastMessageLine({ last_message: null, last_message_mine: false })).toBe("");
  });
});

describe("canSendMessage", () => {
  it("refuses blanks and over-long text", () => {
    expect(canSendMessage("")).toBe(false);
    expect(canSendMessage("   ")).toBe(false);
    expect(canSendMessage("hi")).toBe(true);
    expect(canSendMessage("x".repeat(MAX_CHAT_MESSAGE_LENGTH))).toBe(true);
    expect(canSendMessage("x".repeat(MAX_CHAT_MESSAGE_LENGTH + 1))).toBe(false);
  });

  it("ignores spaces around the text when counting", () => {
    expect(canSendMessage(`  ${"x".repeat(MAX_CHAT_MESSAGE_LENGTH)}  `)).toBe(true);
  });
});

describe("formatChatTime", () => {
  const now = new Date("2026-03-02T12:00:00");

  it("shows only the time for today", () => {
    expect(formatChatTime("2026-03-02T09:05:00", now)).toMatch(/^9:05\s?am$/i);
  });

  it("adds the date for earlier days", () => {
    expect(formatChatTime("2026-03-01T16:30:00", now)).toMatch(/^1 Mar, 4:30\s?pm$/i);
  });
});
