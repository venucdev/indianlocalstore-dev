import { describe, expect, it } from "vitest";

import { urlBase64ToBytes, webPushSupported } from "./web-push";

describe("the server's key, as the browser wants it", () => {
  it("turns URL-safe base64 into bytes, with or without padding", () => {
    // "hello" is aGVsbG8=, and the URL-safe form drops the padding.
    expect([...urlBase64ToBytes("aGVsbG8")]).toEqual([104, 101, 108, 108, 111]);
    expect([...urlBase64ToBytes("aGVsbG8=")]).toEqual([104, 101, 108, 108, 111]);
  });

  it("reads the URL-safe alphabet (- and _) like + and /", () => {
    // The bytes 251, 255, 191 are "+/+/" in plain base64, and "-_-_" in the URL-safe form.
    expect([...urlBase64ToBytes("-_-_")]).toEqual([251, 255, 191]);
  });
});

describe("whether this browser can get alerts", () => {
  it("says no where there is no browser", () => {
    expect(webPushSupported()).toBe(false);
  });
});
