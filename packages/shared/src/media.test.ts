import { describe, expect, it } from "vitest";

import { MAX_IMAGE_BYTES, imageProblem } from "./media";

describe("imageProblem", () => {
  it("accepts the three allowed types", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      expect(imageProblem({ type, size: 1000 })).toBeNull();
    }
  });

  it("refuses other files", () => {
    expect(imageProblem({ type: "application/pdf", size: 1000 })).toMatch(/JPG, PNG or WebP/);
    expect(imageProblem({ type: "image/gif", size: 1000 })).not.toBeNull();
    expect(imageProblem({ type: "", size: 1000 })).not.toBeNull();
  });

  it("refuses photos over the limit but not exactly at it", () => {
    expect(imageProblem({ type: "image/png", size: MAX_IMAGE_BYTES })).toBeNull();
    expect(imageProblem({ type: "image/png", size: MAX_IMAGE_BYTES + 1 })).toMatch(/under 5 MB/);
  });
});
