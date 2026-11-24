import { initials } from "./AccountCard";

describe("initials", () => {
  it("takes the first letter of the first two words", () => {
    expect(initials("Lakshmi Kumar")).toBe("LK");
    expect(initials("Asha Rao Nair")).toBe("AR");
  });

  it("copes with one name, extra spaces and lower case", () => {
    expect(initials("meera")).toBe("M");
    expect(initials("  asha   rao ")).toBe("AR");
  });

  it("shows a question mark when there is no name", () => {
    expect(initials("   ")).toBe("?");
  });
});
