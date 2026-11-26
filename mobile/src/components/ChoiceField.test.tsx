import { fireEvent, render, screen } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";

import { ChoiceField } from "./ChoiceField";

const options = [
  { value: "grocery", label: "Grocery & Staples" },
  { value: "dairy", label: "Dairy & Bakery" },
];

async function renderField(value = "") {
  const onChange = jest.fn();
  await render(
    <PaperProvider>
      <ChoiceField label="Category" value={value} options={options} onChange={onChange} />
    </PaperProvider>,
  );
  return onChange;
}

describe("ChoiceField", () => {
  it("shows the label of the chosen option", async () => {
    await renderField("dairy");
    expect(screen.getByDisplayValue("Dairy & Bakery")).toBeTruthy();
  });

  it("is empty when nothing is chosen", async () => {
    await renderField();
    expect(screen.getByLabelText("Category").props.value).toBe("");
  });

  it("opens the list and reports the option that was tapped", async () => {
    const onChange = await renderField();
    expect(screen.queryByText("Grocery & Staples")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Choose category"));
    await fireEvent.press(await screen.findByText("Grocery & Staples"));

    expect(onChange).toHaveBeenCalledWith("grocery");
  });
});
