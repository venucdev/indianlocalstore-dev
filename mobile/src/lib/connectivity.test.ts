import { isOffline } from "./connectivity";

describe("isOffline", () => {
  it("is online when connected and reachable", () => {
    expect(isOffline({ isConnected: true, isInternetReachable: true })).toBe(false);
  });

  it("is offline when not connected", () => {
    expect(isOffline({ isConnected: false, isInternetReachable: false })).toBe(true);
    expect(isOffline({ isConnected: false })).toBe(true);
  });

  it("is offline when connected to Wi-Fi that has no internet", () => {
    expect(isOffline({ isConnected: true, isInternetReachable: false })).toBe(true);
  });

  it("does not call the phone offline while it is still finding out", () => {
    expect(isOffline({})).toBe(false);
    expect(isOffline({ isConnected: true })).toBe(false);
  });
});
