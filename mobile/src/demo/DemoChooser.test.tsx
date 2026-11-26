import { fireEvent, render, screen } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";

import { ApiError } from "~/lib/api-client";
import { DemoChooser } from "./DemoChooser";

const mockLoginDemo = jest.fn();

jest.mock("expo-router", () => ({ Link: ({ children }: { children: string }) => children }));
jest.mock("~/lib/auth", () => ({ useAuth: () => ({ loginDemo: mockLoginDemo }) }));
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

async function renderChooser() {
  await render(
    <PaperProvider>
      <DemoChooser />
    </PaperProvider>,
  );
}

describe("DemoChooser", () => {
  beforeEach(() => mockLoginDemo.mockReset());

  it("offers a shopper and a shop owner", async () => {
    await renderChooser();
    expect(screen.getByLabelText("I'm a shopper")).toBeTruthy();
    expect(screen.getByLabelText("I run a shop")).toBeTruthy();
  });

  it("signs in as the shopper with one tap", async () => {
    mockLoginDemo.mockResolvedValue(undefined);
    await renderChooser();
    await fireEvent.press(screen.getByLabelText("I'm a shopper"));
    expect(mockLoginDemo).toHaveBeenCalledWith("customer");
  });

  it("signs in as the shop owner with one tap", async () => {
    mockLoginDemo.mockResolvedValue(undefined);
    await renderChooser();
    await fireEvent.press(screen.getByLabelText("I run a shop"));
    expect(mockLoginDemo).toHaveBeenCalledWith("seller");
  });

  it("says what to do when the demo data is missing", async () => {
    mockLoginDemo.mockRejectedValue(
      new ApiError(409, "demo_not_ready", "The demo accounts don't exist yet. Run: seed_demo"),
    );
    await renderChooser();
    await fireEvent.press(screen.getByLabelText("I'm a shopper"));
    expect(await screen.findByText(/don't exist yet/)).toBeTruthy();
  });

  it("explains an unreachable server in plain words", async () => {
    mockLoginDemo.mockRejectedValue(new Error("Network request failed"));
    await renderChooser();
    await fireEvent.press(screen.getByLabelText("I run a shop"));
    expect(await screen.findByText(/couldn't reach the demo server/)).toBeTruthy();
  });

  it("lets the choice be made again after a failure", async () => {
    mockLoginDemo.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(undefined);
    await renderChooser();
    await fireEvent.press(screen.getByLabelText("I'm a shopper"));
    await screen.findByText(/couldn't reach/);
    await fireEvent.press(screen.getByLabelText("I'm a shopper"));
    expect(mockLoginDemo).toHaveBeenCalledTimes(2);
  });
});
