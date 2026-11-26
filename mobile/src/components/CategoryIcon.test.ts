import { MaterialIcons } from "@expo/vector-icons";
import { CATEGORY_ICONS } from "@ils/shared";

import { materialIconName } from "./CategoryIcon";

describe("materialIconName", () => {
  it.each(CATEGORY_ICONS)("draws the shared %s icon rather than the fallback", (icon) => {
    const name = materialIconName(icon);
    expect(name).not.toBe("storefront");
    expect(name in MaterialIcons.glyphMap).toBe(true);
  });

  it("falls back to a storefront for names it doesn't know", () => {
    expect(materialIconName("not_a_real_icon")).toBe("storefront");
  });
});
