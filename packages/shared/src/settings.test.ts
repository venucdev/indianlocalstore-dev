import { describe, expect, it } from "vitest";

import { NOTIFICATION_SETTINGS, profileChanged, withDefaults } from "./settings";

describe("withDefaults", () => {
  it("counts a missing setting as on", () => {
    expect(withDefaults({})).toEqual({ push_orders: true, email_orders: true, push_chat: true });
    expect(withDefaults(undefined).email_orders).toBe(true);
  });

  it("keeps a setting that was switched off", () => {
    expect(withDefaults({ email_orders: false }).email_orders).toBe(false);
  });
});

describe("NOTIFICATION_SETTINGS", () => {
  it("lists every setting once", () => {
    expect(NOTIFICATION_SETTINGS.map((item) => item.key).sort()).toEqual([
      "email_orders",
      "push_chat",
      "push_orders",
    ]);
  });
});

describe("profileChanged", () => {
  const saved = { full_name: "Meera Rao", phone: "+919845012345" };

  it("is false when nothing differs, ignoring stray spaces", () => {
    expect(profileChanged(saved, { fullName: " Meera Rao ", phone: "+919845012345" })).toBe(false);
  });

  it("is true when the name or phone differs", () => {
    expect(profileChanged(saved, { fullName: "Meera R", phone: "+919845012345" })).toBe(true);
    expect(profileChanged(saved, { fullName: "Meera Rao", phone: "" })).toBe(true);
  });

  it("treats no phone on file as an empty box", () => {
    expect(profileChanged({ full_name: "A", phone: null }, { fullName: "A", phone: "" })).toBe(
      false,
    );
  });
});
