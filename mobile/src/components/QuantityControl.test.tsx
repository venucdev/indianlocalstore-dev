import { fireEvent, render, screen } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";

import { QuantityControl } from "./QuantityControl";

async function renderControl(quantity: number, max = 5) {
  const onChange = jest.fn();
  await render(
    <PaperProvider>
      <QuantityControl quantity={quantity} max={max} label="Toor Dal 1 kg" onChange={onChange} />
    </PaperProvider>,
  );
  return onChange;
}

describe("QuantityControl", () => {
  it("shows an Add button when nothing is in the cart, and adds one", async () => {
    const onChange = await renderControl(0);
    await fireEvent.press(screen.getByLabelText("Add Toor Dal 1 kg"));
    expect(onChange).toHaveBeenCalledWith(1);
  });

  it("shows the count with minus and plus once something is in the cart", async () => {
    const onChange = await renderControl(2);
    expect(screen.getByText("2")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Add one more Toor Dal 1 kg"));
    expect(onChange).toHaveBeenLastCalledWith(3);

    await fireEvent.press(screen.getByLabelText("Remove one Toor Dal 1 kg"));
    expect(onChange).toHaveBeenLastCalledWith(1);
  });

  it("goes back to zero from one", async () => {
    const onChange = await renderControl(1);
    await fireEvent.press(screen.getByLabelText("Remove one Toor Dal 1 kg"));
    expect(onChange).toHaveBeenCalledWith(0);
  });

  it("stops adding at the maximum", async () => {
    const onChange = await renderControl(5, 5);
    await fireEvent.press(screen.getByLabelText("Add one more Toor Dal 1 kg"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("can't add when nothing is left", async () => {
    const onChange = await renderControl(0, 0);
    await fireEvent.press(screen.getByLabelText("Add Toor Dal 1 kg"));
    expect(onChange).not.toHaveBeenCalled();
  });
});
