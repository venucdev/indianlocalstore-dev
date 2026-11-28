import { describe, expect, it } from "vitest";

import { LEGAL_DOCUMENTS, LEGAL_DETAILS } from "./legal";

describe("legal documents", () => {
  it("has a title, a summary and sections with something to read", () => {
    for (const document of Object.values(LEGAL_DOCUMENTS)) {
      expect(document.title).not.toBe("");
      expect(document.summary).not.toBe("");
      for (const section of document.sections) {
        expect(section.heading).not.toBe("");
        const lines = (section.paragraphs?.length ?? 0) + (section.items?.length ?? 0);
        expect(lines).toBeGreaterThan(0);
      }
    }
  });

  it("uses each heading once, since headings are the list keys on both screens", () => {
    for (const document of Object.values(LEGAL_DOCUMENTS)) {
      const headings = document.sections.map((section) => section.heading);
      expect(new Set(headings).size).toBe(headings.length);
    }
  });

  it("puts the business details into the text", () => {
    const text = JSON.stringify(LEGAL_DOCUMENTS.privacy) + JSON.stringify(LEGAL_DOCUMENTS.terms);
    expect(text).toContain(LEGAL_DETAILS.privacyEmail);
    expect(text).toContain(LEGAL_DETAILS.grievanceName);
  });
});
