import type { SellerOrder } from "@ils/shared";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";

import { OrderActions } from "./OrderActions";

const mockMutate = jest.fn();

jest.mock("~/features/seller/queries", () => ({
  useMoveOrder: () => ({
    mutate: mockMutate,
    isPending: false,
    isError: false,
    error: null,
    variables: undefined,
  }),
}));

const order = {
  id: "o1",
  fulfillment: "delivery",
  actions: ["accepted", "rejected"],
} as unknown as SellerOrder;

async function renderActions(props: { compact?: boolean } = {}) {
  await render(
    <PaperProvider>
      <OrderActions order={order} {...props} />
    </PaperProvider>,
  );
}

describe("OrderActions", () => {
  beforeEach(() => mockMutate.mockClear());

  it("moves the order on with one tap", async () => {
    await renderActions();
    await fireEvent.press(screen.getByText("Accept order"));
    expect(mockMutate).toHaveBeenCalledWith(
      { toStatus: "accepted", reason: undefined },
      expect.anything(),
    );
  });

  it("asks for a reason before rejecting, and sends it trimmed", async () => {
    await renderActions();
    await fireEvent.press(screen.getByText("Reject order"));
    expect(mockMutate).not.toHaveBeenCalled();

    await fireEvent.changeText(
      screen.getByLabelText("Why can't you take this order?"),
      "  Out of stock ",
    );
    await fireEvent.press(screen.getByText("Reject order"));
    expect(mockMutate).toHaveBeenCalledWith(
      { toStatus: "rejected", reason: "Out of stock" },
      expect.anything(),
    );
  });

  it("goes back to the buttons when the shop keeps the order", async () => {
    await renderActions();
    await fireEvent.press(screen.getByText("Reject order"));
    await fireEvent.press(screen.getByText("Keep it"));
    expect(screen.getByText("Accept order")).toBeTruthy();
  });

  it("offers only the main next step on a list card", async () => {
    await renderActions({ compact: true });
    expect(screen.getByText("Accept order")).toBeTruthy();
    expect(screen.queryByText("Reject order")).toBeNull();
  });
});
