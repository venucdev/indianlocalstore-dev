import { act, renderHook } from "@testing-library/react-native";

import { useDebouncedValue } from "./use-debounced-value";

describe("useDebouncedValue", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("starts with the first value", async () => {
    const { result } = await renderHook(() => useDebouncedValue("atta"));
    expect(result.current).toBe("atta");
  });

  it("waits until typing stops before changing", async () => {
    const { result, rerender } = await renderHook(
      ({ value }: { value: string }) => useDebouncedValue(value, 300),
      { initialProps: { value: "a" } },
    );

    await rerender({ value: "at" });
    await rerender({ value: "att" });
    await act(() => jest.advanceTimersByTime(299));
    expect(result.current).toBe("a");

    await act(() => jest.advanceTimersByTime(1));
    expect(result.current).toBe("att");
  });
});
