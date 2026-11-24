import type { UseFormSetError } from "react-hook-form";

import { ApiError } from "~/lib/api-client";
import { showServerError } from "./form-errors";

const setError = jest.fn() as unknown as UseFormSetError<{ email: string; password: string }>;

beforeEach(() => jest.clearAllMocks());

describe("showServerError", () => {
  it("puts a field's message under that field", () => {
    const error = new ApiError(400, "validation_error", "Please correct the highlighted fields.", {
      password: ["This password is too common."],
    });

    const general = showServerError(error, setError, ["email", "password"]);

    expect(setError).toHaveBeenCalledWith("password", { message: "This password is too common." });
    expect(general).toBeUndefined();
  });

  it("returns a general message when no field matches", () => {
    const error = new ApiError(401, "invalid_credentials", "Wrong email or password.");

    expect(showServerError(error, setError, ["email", "password"])).toBe(
      "Wrong email or password.",
    );
    expect(setError).not.toHaveBeenCalled();
  });

  it("prefers a form-level message the server sends", () => {
    const error = new ApiError(400, "validation_error", "Fix the form.", {
      non_field_errors: ["Try again later."],
    });

    expect(showServerError(error, setError, ["email"])).toBe("Try again later.");
  });

  it("says something went wrong for anything that is not an API error", () => {
    expect(showServerError(new Error("boom"), setError, ["email"])).toBe(
      "Something went wrong. Please try again.",
    );
  });
});
