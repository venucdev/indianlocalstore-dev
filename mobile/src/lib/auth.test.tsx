import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { fetchMe } from "~/features/auth/api";
import { ApiError, refreshAccessToken, type RefreshResult } from "./api-client";
import { AuthProvider, useAuth } from "./auth";
import { clearRefreshToken } from "./token-store";

jest.mock("./api-client", () => ({
  ...jest.requireActual("./api-client"),
  refreshAccessToken: jest.fn(),
  onSessionLost: jest.fn(),
  setAccessToken: jest.fn(),
}));
jest.mock("./token-store", () => ({
  readRefreshToken: jest.fn().mockResolvedValue("stored"),
  saveRefreshToken: jest.fn().mockResolvedValue(undefined),
  clearRefreshToken: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("~/features/auth/api", () => ({ fetchMe: jest.fn() }));
jest.mock("~/features/notifications/push", () => ({ forgetDevice: jest.fn() }));

const refresh = refreshAccessToken as jest.MockedFunction<typeof refreshAccessToken>;
const me = fetchMe as jest.MockedFunction<typeof fetchMe>;
const shopper = { id: "u1", email: "asha@example.com", role: "customer" } as Awaited<
  ReturnType<typeof fetchMe>
>;

function Status() {
  const { status } = useAuth();
  return <Text>{status}</Text>;
}

async function openApp() {
  await render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <Status />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

async function waitAMinute() {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(60_000);
  });
}

function refreshAnswers(...results: RefreshResult[]) {
  for (const result of results) refresh.mockResolvedValueOnce(result);
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});

afterEach(() => {
  jest.useRealTimers();
});

describe("restoring the session when the app opens", () => {
  it("keeps the saved session while the server can't be reached, and signs in once it can", async () => {
    refreshAnswers(...Array<RefreshResult>(8).fill("unavailable"), "ok");
    me.mockResolvedValue(shopper);

    await openApp();
    await waitAMinute();
    await waitAMinute();

    expect(clearRefreshToken).not.toHaveBeenCalled();
    expect(screen.getByText("authenticated")).toBeTruthy();
  });

  it("keeps the saved session when loading the account fails for want of a connection", async () => {
    refresh.mockResolvedValue("ok");
    me.mockRejectedValueOnce(new ApiError(0, "network_error", "offline")).mockResolvedValue(
      shopper,
    );

    await openApp();
    await waitAMinute();

    expect(clearRefreshToken).not.toHaveBeenCalled();
    expect(screen.getByText("authenticated")).toBeTruthy();
  });

  it("signs out when the server refuses the saved session", async () => {
    refreshAnswers("rejected");

    await openApp();
    await waitAMinute();

    expect(screen.getByText("anonymous")).toBeTruthy();
  });
});
