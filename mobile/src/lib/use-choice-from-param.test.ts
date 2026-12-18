import { act, renderHook } from "@testing-library/react-native";

import { useChoiceFromParam } from "./use-choice-from-param";

describe("useChoiceFromParam", () => {
  it("starts from the screen's parameter", async () => {
    const { result } = await renderHook(() => useChoiceFromParam("home"));

    expect(result.current[0]).toBe("home");
  });

  it("follows the parameter when the screen is opened again with a new one", async () => {
    // Coming back from the address form reuses the open checkout screen with ?address=<new one>.
    const { result, rerender } = await renderHook(
      ({ param }: { param?: string }) => useChoiceFromParam(param),
      { initialProps: { param: undefined as string | undefined } },
    );

    await rerender({ param: "work" });

    expect(result.current[0]).toBe("work");
  });

  it("keeps what the person picked until the parameter changes", async () => {
    const { result, rerender } = await renderHook(
      ({ param }: { param?: string }) => useChoiceFromParam(param),
      { initialProps: { param: "home" as string | undefined } },
    );

    await act(() => result.current[1]("office"));
    await rerender({ param: "home" });
    expect(result.current[0]).toBe("office");

    await rerender({ param: "new-flat" });
    expect(result.current[0]).toBe("new-flat");
  });
});
