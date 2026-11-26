import { fireEvent, render, screen } from "@testing-library/react-native";

import { ErrorScreen } from "./ErrorScreen";

describe("ErrorScreen", () => {
  it("says something went wrong and offers to try again", async () => {
    const retry = jest.fn();
    await render(<ErrorScreen error={new Error("boom")} retry={retry} />);

    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.getByText(/Your orders and cart are safe/)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("shows the error message while developing", async () => {
    await render(<ErrorScreen error={new Error("Cannot read property")} retry={() => undefined} />);

    expect(screen.getByText("Cannot read property")).toBeTruthy();
  });
});
